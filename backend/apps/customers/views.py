from django.db import transaction
from django.db.models import Count, Max, Min, Q, Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.appointments.models import AppointmentStatus as S
from apps.appointments.selectors import can_view_all, professional_of
from apps.audit.services import audit
from apps.core.exceptions import BusinessRuleError
from apps.core.utils import normalize_phone
from apps.core.views import TenantScopedViewSet

from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(TenantScopedViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    required_perms = {"read": "customers.view", "write": "customers.manage", "anonymize": "team.manage"}
    search_fields = ["name", "phone", "phone_normalized", "email"]
    ordering_fields = ["name", "created_at", "last_visit", "total_spent"]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_required_permission(self, request):
        # profissionais podem cadastrar clientes ao criar agendamento manual
        if getattr(self, "action", None) == "create" and request.membership.has_perm("agenda.manage"):
            return None
        return super().get_required_permission(request)

    def get_queryset(self):
        qs = super().get_queryset()
        membership = self.request.membership
        appt_filter = Q()
        if not can_view_all(membership):
            prof = professional_of(membership)
            if prof is None:
                return qs.none()
            qs = qs.filter(appointments__professional=prof).distinct() if self.action != "create" else qs
            appt_filter = Q(appointments__professional=prof)
        now = timezone.now()
        qs = qs.annotate(
            total_spent=Sum("appointments__amount_paid", filter=appt_filter & Q(appointments__status=S.COMPLETED)),
            visits=Count("appointments", filter=appt_filter & Q(appointments__status=S.COMPLETED), distinct=True),
            no_shows=Count("appointments", filter=appt_filter & Q(appointments__status=S.NO_SHOW), distinct=True),
            cancellations=Count("appointments", filter=appt_filter & Q(appointments__status=S.CANCELLED), distinct=True),
            last_visit=Max("appointments__start_at", filter=appt_filter & Q(appointments__status=S.COMPLETED)),
            next_visit=Min(
                "appointments__start_at",
                filter=appt_filter
                & Q(appointments__start_at__gte=now, appointments__status__in=[S.PENDING, S.CONFIRMED, S.WAITING]),
            ),
        )
        qs = qs.order_by("name", "id")
        q = self.request.query_params.get("q")
        if q:
            digits = normalize_phone(q) if any(c.isdigit() for c in q) else ""
            cond = Q(name__icontains=q)
            if digits:
                cond |= Q(phone_normalized__contains="".join(ch for ch in q if ch.isdigit()))
            qs = qs.filter(cond)
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(tenant=self.request.tenant)
        audit("customer.created", request=self.request, entity=obj)

    def perform_update(self, serializer):
        obj = serializer.save()
        audit("customer.updated", request=self.request, entity=obj, data={"fields": sorted(serializer.validated_data)})

    def perform_destroy(self, instance):
        if instance.appointments.exists():
            raise BusinessRuleError(
                "Cliente com histórico não pode ser excluído. Use a anonimização (LGPD).", status_code=409
            )
        audit("customer.deleted", request=self.request, entity=instance)
        instance.delete()

    @extend_schema(summary="Histórico de atendimentos do cliente")
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        from apps.appointments.selectors import visible_appointments
        from apps.appointments.serializers import AppointmentListSerializer

        customer = self.get_object()
        qs = (
            visible_appointments(request)
            .filter(customer=customer)
            .select_related("professional", "customer")
            .prefetch_related("items")
            .order_by("-start_at")[:100]
        )
        return Response(AppointmentListSerializer(qs, many=True).data)

    @extend_schema(summary="Anonimiza dados pessoais do cliente (LGPD)", request=None)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def anonymize(self, request, pk=None):
        customer = self.get_object()
        if customer.anonymized_at:
            raise BusinessRuleError("Cliente já anonimizado.", status_code=409)
        customer.name = "Cliente anonimizado"
        customer.phone = f"000{str(customer.pk.int)[:10]}"
        customer.email = ""
        customer.birthday = None
        customer.notes = ""
        customer.marketing_opt_in = False
        customer.anonymized_at = timezone.now()
        customer.save()
        customer.appointments.update(customer_notes="")
        audit("customer.anonymized", request=request, entity=customer)
        return Response(CustomerSerializer(customer, context=self.get_serializer_context()).data)
