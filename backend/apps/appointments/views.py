from datetime import datetime, time, timedelta

from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.core.exceptions import BusinessRuleError
from apps.core.utils import normalize_phone
from apps.core.views import TenantContextMixin
from apps.customers.models import Customer
from apps.scheduling.engine import tenant_tz

from . import services
from .models import Appointment
from .selectors import can_view_all, professional_of, visible_appointments
from .serializers import (
    AppointmentCreateSerializer,
    AppointmentDetailSerializer,
    AppointmentListSerializer,
    FinishSerializer,
    NotesSerializer,
    PaymentSerializer,
    ReasonSerializer,
    RegisterPaymentsSerializer,
    RescheduleSerializer,
    SettleDepositSerializer,
)

ACTION_PERMS = {
    "list": None,
    "retrieve": None,
    "create": "agenda.manage",
    "confirm": "agenda.manage",
    "cancel": "agenda.manage",
    "reschedule": "agenda.manage",
    "notes": "agenda.manage",
    "check_in": "agenda.operate",
    "start": "agenda.operate",
    "finish": "agenda.operate",
    "no_show": "agenda.operate",
    "payments": "finance.register_payment",
    "confirm_deposit": "finance.register_payment",
    "settle_deposit": "finance.register_payment",
}


class AppointmentViewSet(
    TenantContextMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet
):
    serializer_class = AppointmentListSerializer
    required_perms = ACTION_PERMS
    search_fields = ["code", "customer__name", "customer__phone"]
    ordering_fields = ["start_at", "created_at", "total"]
    ordering = ["start_at"]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return AppointmentDetailSerializer
        return super().get_serializer_class()

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["tenant"] = getattr(self.request, "tenant", None)
        return ctx

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Appointment.objects.none()
        qs = visible_appointments(self.request).select_related("customer", "professional").prefetch_related("items")
        if self.action == "retrieve":
            qs = qs.prefetch_related("events__actor", "payments__received_by")
        p = self.request.query_params
        tz = tenant_tz(self.request.tenant)
        if p.get("date"):
            day = datetime.fromisoformat(p["date"]).date()
            start = datetime.combine(day, time.min, tzinfo=tz)
            qs = qs.filter(start_at__gte=start, start_at__lt=start + timedelta(days=1))
        if p.get("date_from"):
            qs = qs.filter(start_at__gte=datetime.combine(datetime.fromisoformat(p["date_from"]).date(), time.min, tzinfo=tz))
        if p.get("date_to"):
            end = datetime.combine(datetime.fromisoformat(p["date_to"]).date(), time.min, tzinfo=tz) + timedelta(days=1)
            qs = qs.filter(start_at__lt=end)
        if p.get("professional"):
            qs = qs.filter(professional_id=p["professional"])
        if p.get("customer"):
            qs = qs.filter(customer_id=p["customer"])
        if p.get("status"):
            qs = qs.filter(status__in=p["status"].split(","))
        if p.get("payment_status"):
            qs = qs.filter(payment_status__in=p["payment_status"].split(","))
        if p.get("deposit_status"):
            qs = qs.filter(deposit_status__in=p["deposit_status"].split(","))
        return qs

    def _ensure_can_act_on(self, appt_professional):
        m = self.request.membership
        if not can_view_all(m):
            own = professional_of(m)
            if not own or own.pk != appt_professional.pk:
                raise PermissionDenied("Você só pode gerenciar os seus próprios atendimentos.")

    @extend_schema(
        summary="Lista agendamentos",
        parameters=[
            OpenApiParameter("date", str), OpenApiParameter("date_from", str), OpenApiParameter("date_to", str),
            OpenApiParameter("professional", str), OpenApiParameter("status", str), OpenApiParameter("customer", str),
        ],
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(summary="Cria agendamento manual", request=AppointmentCreateSerializer, responses=AppointmentDetailSerializer)
    @transaction.atomic
    def create(self, request, *args, **kwargs):
        s = AppointmentCreateSerializer(data=request.data, context=self.get_serializer_context())
        s.is_valid(raise_exception=True)
        d = s.validated_data
        tenant = request.tenant
        professional = d.get("professional_id")
        if not can_view_all(request.membership):
            own = professional_of(request.membership)
            if own is None:
                raise PermissionDenied("Seu usuário não está vinculado a um profissional.")
            if professional and professional.pk != own.pk:
                raise PermissionDenied("Você só pode agendar na sua própria agenda.")
            professional = own

        customer = d.get("customer_id")
        if customer is None:
            nc = d["new_customer"]
            normalized = normalize_phone(nc["phone"])
            if len(normalized) < 12:
                raise BusinessRuleError("Telefone do cliente inválido.")
            customer = Customer.objects.filter(tenant=tenant, phone_normalized=normalized).first()
            if customer is None:
                customer = Customer.objects.create(
                    tenant=tenant, name=nc["name"].strip(), phone=nc["phone"], email=nc.get("email", "")
                )

        appt, _ = services.create_appointment(
            tenant=tenant,
            customer=customer,
            services=d["service_ids"],
            start_at=d["start_at"],
            professional=professional,
            source=Appointment.Source.PANEL,
            actor=request.user,
            internal_notes=d.get("internal_notes", ""),
        )
        return Response(self._detail(appt), status=status.HTTP_201_CREATED)

    def _detail(self, appt):
        appt = self.get_queryset().prefetch_related("events__actor", "payments__received_by").get(pk=appt.pk)
        return AppointmentDetailSerializer(appt, context=self.get_serializer_context()).data

    def _transition(self, request, action_name):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        s = ReasonSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        appt = services.transition(appt, action_name, actor=request.user, reason=s.validated_data.get("reason", ""))
        return Response(self._detail(appt))

    @extend_schema(summary="Confirmar agendamento pendente", request=ReasonSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        return self._transition(request, "confirm")

    @extend_schema(summary="Registrar chegada do cliente", request=ReasonSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"], url_path="check-in")
    def check_in(self, request, pk=None):
        return self._transition(request, "check_in")

    @extend_schema(summary="Iniciar atendimento", request=ReasonSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def start(self, request, pk=None):
        return self._transition(request, "start")

    @extend_schema(summary="Marcar ausência", request=ReasonSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"], url_path="no-show")
    def no_show(self, request, pk=None):
        return self._transition(request, "no_show")

    @extend_schema(summary="Cancelar agendamento", request=ReasonSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._transition(request, "cancel")

    @extend_schema(summary="Finalizar atendimento", request=FinishSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def finish(self, request, pk=None):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        s = FinishSerializer(data=request.data, context=self.get_serializer_context())
        s.is_valid(raise_exception=True)
        d = s.validated_data
        appt = services.finish(
            appt,
            actor=request.user,
            notes=d.get("notes", ""),
            services=d.get("service_ids"),
            discount=d.get("discount") or services.ZERO,
            surcharge=d.get("surcharge") or services.ZERO,
            can_adjust=request.membership.has_perm("finance.discount"),
        )
        return Response(self._detail(appt))

    @extend_schema(summary="Remarcar", request=RescheduleSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        s = RescheduleSerializer(data=request.data, context=self.get_serializer_context())
        s.is_valid(raise_exception=True)
        prof = s.validated_data.get("professional_id")
        if prof:
            self._ensure_can_act_on(prof)
        appt = services.reschedule(
            appt, start_at=s.validated_data["start_at"], professional=prof, actor=request.user,
            reason=s.validated_data.get("reason", ""),
        )
        return Response(self._detail(appt))

    @extend_schema(summary="Observações internas", request=NotesSerializer, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"])
    def notes(self, request, pk=None):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        s = NotesSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.update_notes(appt, internal_notes=s.validated_data["internal_notes"], actor=request.user)
        return Response(self._detail(appt))

    @extend_schema(
        summary="Pagamentos do atendimento (GET lista, POST registra — permite dividir entre formas)",
        request=RegisterPaymentsSerializer,
        responses=PaymentSerializer(many=True),
    )
    @action(detail=True, methods=["get", "post"])
    def payments(self, request, pk=None):
        appt = self.get_object()
        if request.method == "GET":
            return Response(PaymentSerializer(appt.payments.select_related("received_by"), many=True).data)
        self._ensure_can_act_on(appt.professional)
        s = RegisterPaymentsSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        appt, _created = services.register_payments(appt, s.validated_data["payments"], actor=request.user)
        return Response(self._detail(appt), status=status.HTTP_201_CREATED)

    @extend_schema(summary="Confirmar o sinal (Pix conferido)", request=None, responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"], url_path="confirm-deposit")
    def confirm_deposit(self, request, pk=None):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        appt = services.confirm_deposit(appt, actor=request.user)
        return Response(self._detail(appt))

    @extend_schema(summary="Sinal de agendamento cancelado: devolver ou reter", request=SettleDepositSerializer,
                   responses=AppointmentDetailSerializer)
    @action(detail=True, methods=["post"], url_path="settle-deposit")
    def settle_deposit(self, request, pk=None):
        appt = self.get_object()
        self._ensure_can_act_on(appt.professional)
        s = SettleDepositSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        appt = services.settle_cancelled_deposit(
            appt, refund=s.validated_data["refund"], actor=request.user, reason=s.validated_data.get("reason", ""))
        return Response(self._detail(appt))

    def check_permissions(self, request):
        # GET em /payments/ é leitura: não exige permissão de registrar
        if getattr(self, "action", None) == "payments" and request.method == "GET":
            self.required_perms = {**ACTION_PERMS, "payments": None}
        super().check_permissions(request)


