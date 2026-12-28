"""API pública da página exclusiva de cada estabelecimento.

Não existe endpoint de listagem/busca de estabelecimentos: tudo é resolvido pelo slug.
"""

from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.exceptions import BusinessRuleError, SubscriptionInactiveError
from apps.core.utils import hash_token, mask_phone, normalize_phone
from apps.customers.models import Customer
from apps.professionals.models import Professional
from apps.scheduling import engine
from apps.scheduling.serializers import AvailabilityQuerySerializer, resolve_services
from apps.scheduling.views import availability_payload
from apps.services.models import Service
from apps.subscriptions.services import tenant_accepts_bookings
from apps.tenants.models import BusinessHours, Tenant

from . import services, state_machine
from .models import Appointment
from .models import AppointmentStatus as S

NOT_FOUND = "Agendamento não encontrado. Confira o código e o telefone informados."


def get_public_tenant(slug) -> Tenant:
    return get_object_or_404(Tenant, slug=slug, is_active=True, public_page_enabled=True)


def _abs(request, field):
    return request.build_absolute_uri(field.url) if field else None


class PublicBase(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []


class PublicTenantView(PublicBase):
    @extend_schema(summary="Dados públicos do estabelecimento", responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        from apps.showcase.models import PortfolioPhoto
        from apps.showcase.views import rating_summary

        t = get_public_tenant(slug)
        cfg = engine.get_booking_settings(t)
        hours = BusinessHours.objects.filter(tenant=t).order_by("weekday", "start_time")
        return Response(
            {
                "name": t.name,
                "slug": t.slug,
                "segment": t.get_segment_display(),
                "description": t.description,
                "logo": _abs(request, t.logo),
                "cover": _abs(request, t.cover),
                "primary_color": t.primary_color,
                "phone": t.phone,
                "whatsapp": t.whatsapp,
                "instagram": t.instagram,
                "facebook": t.facebook,
                "tiktok": t.tiktok,
                "website": t.website,
                "email": t.email,
                "rating": rating_summary(t),
                "portfolio_count": PortfolioPhoto.objects.filter(tenant=t).count(),
                "address": ", ".join(x for x in [t.address_line, t.address_city, t.address_state] if x),
                "timezone": t.timezone,
                "accepting_bookings": tenant_accepts_bookings(t),
                "business_hours": [
                    {"weekday": h.weekday, "start_time": h.start_time.strftime("%H:%M"), "end_time": h.end_time.strftime("%H:%M")}
                    for h in hours
                ],
                "booking": {
                    "slot_interval_minutes": cfg.slot_interval_minutes,
                    "max_days_ahead": cfg.max_days_ahead,
                    "min_advance_minutes": cfg.min_advance_minutes,
                    "allow_any_professional": cfg.allow_any_professional,
                    "allow_customer_cancel": cfg.allow_customer_cancel,
                    "allow_customer_reschedule": cfg.allow_customer_reschedule,
                    "cancellation_min_hours": cfg.cancellation_min_hours,
                    "notice": cfg.booking_notice,
                    "requires_confirmation": cfg.require_manual_confirmation,
                    "deposit": {"percent": cfg.deposit_percent, "hold_minutes": cfg.deposit_hold_minutes}
                    if cfg.deposit_active else None,
                },
            }
        )


class PublicServicesView(PublicBase):
    @extend_schema(summary="Serviços disponíveis para agendamento online", responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        t = get_public_tenant(slug)
        qs = (
            Service.objects.filter(tenant=t, is_active=True, online_booking=True)
            .filter(professionals__is_active=True, professionals__accepts_online_booking=True)
            .select_related("category")
            .prefetch_related("professionals")
            .distinct()
            .order_by("category__sort_order", "sort_order", "name")
        )
        return Response(
            [
                {
                    "id": str(s.pk),
                    "name": s.name,
                    "description": s.description,
                    "category": s.category.name if s.category else None,
                    "category_icon": s.category.icon if s.category else "",
                    "price": str(s.price),
                    "duration_minutes": s.duration_minutes,
                    "image": _abs(request, s.image),
                    "professional_ids": [
                        str(p.pk) for p in s.professionals.all() if p.is_active and p.accepts_online_booking
                    ],
                }
                for s in qs
            ]
        )


class PublicProfessionalsView(PublicBase):
    @extend_schema(summary="Profissionais habilitados", parameters=[OpenApiParameter("services", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        t = get_public_tenant(slug)
        ids = request.query_params.get("services")
        if ids:
            q = AvailabilityQuerySerializer(data={"date": timezone.now().date(), "services": ids})
            q.is_valid(raise_exception=True)
            svcs = resolve_services(t, q.validated_data["services"], public=True)
            profs = engine.eligible_professionals(t, svcs, public=True)
        else:
            profs = Professional.objects.filter(tenant=t, is_active=True, accepts_online_booking=True)
        return Response(
            [
                {"id": str(p.pk), "name": p.public_name, "specialties": p.specialties, "photo": _abs(request, p.photo)}
                for p in profs
            ]
        )


class PublicAvailabilityView(PublicBase):
    @extend_schema(
        summary="Horários disponíveis",
        parameters=[
            OpenApiParameter("date", str, required=True),
            OpenApiParameter("services", str, required=True),
            OpenApiParameter("professional", str, description="UUID ou 'any'"),
        ], responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        t = get_public_tenant(slug)
        q = AvailabilityQuerySerializer(data=request.query_params)
        q.is_valid(raise_exception=True)
        data = dict(q.validated_data)
        data.pop("exclude_appointment", None)
        svcs = resolve_services(t, data["services"], public=True)
        if not tenant_accepts_bookings(t):
            return Response({"date": data["date"].isoformat(), "professionals": [], "slots": [], "closed": True})
        return Response(availability_payload(t, svcs, data, public=True))


class PublicBookingSerializer(serializers.Serializer):
    service_ids = serializers.ListField(child=serializers.UUIDField(), min_length=1, max_length=10)
    professional_id = serializers.UUIDField(required=False, allow_null=True)
    start_at = serializers.DateTimeField()
    name = serializers.CharField(max_length=120, min_length=2)
    phone = serializers.CharField(max_length=20)
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True)
    accept_privacy = serializers.BooleanField()

    def validate_phone(self, value):
        n = normalize_phone(value)
        if len(n) < 12 or len(n) > 13:
            raise serializers.ValidationError("Informe um celular válido com DDD.")
        return value

    def validate_accept_privacy(self, value):
        if not value:
            raise serializers.ValidationError("É necessário concordar com a política de privacidade.")
        return value


def public_appointment_payload(request, appt: Appointment, token: str | None = None) -> dict:
    tz = engine.tenant_tz(appt.tenant)
    cfg = engine.get_booking_settings(appt.tenant)
    deadline = appt.start_at - timedelta(hours=cfg.cancellation_min_hours)
    can_change = appt.status in state_machine.RESCHEDULABLE and timezone.now() <= deadline
    data = {
        "code": appt.code,
        "status": appt.status,
        "status_label": appt.get_status_display(),
        "start_at": appt.start_at.astimezone(tz).isoformat(),
        "end_at": appt.end_at.astimezone(tz).isoformat(),
        "professional": appt.professional.public_name,
        "professional_id": str(appt.professional_id),
        "services": [{"id": str(i.service_id) if i.service_id else None, "name": i.name, "price": str(i.price),
                      "duration_minutes": i.duration_minutes} for i in appt.items.all()],
        "total": str(appt.total),
        "customer_name": appt.customer.name,
        "customer_phone": mask_phone(appt.customer.phone),
        "tenant": {"name": appt.tenant.name, "slug": appt.tenant.slug, "address": ", ".join(
            x for x in [appt.tenant.address_line, appt.tenant.address_city] if x), "phone": appt.tenant.whatsapp or appt.tenant.phone},
        "can_cancel": can_change and cfg.allow_customer_cancel,
        "can_reschedule": can_change and cfg.allow_customer_reschedule,
        "change_deadline": deadline.astimezone(tz).isoformat(),
    }
    data["deposit"] = _deposit_payload(appt, cfg)
    review = getattr(appt, "review", None) if hasattr(appt, "review") else None
    data["review"] = {"rating": review.rating, "comment": review.comment} if review else None
    data["can_review"] = appt.status == S.COMPLETED and review is None
    if token:
        data["token"] = token
    return data


def _deposit_payload(appt: Appointment, cfg) -> dict | None:
    from apps.core.pix import brcode

    D = Appointment.DepositStatus
    if not appt.deposit_status:
        return None
    data = {
        "amount": str(appt.deposit_amount),
        "status": appt.deposit_status,
        "status_label": appt.get_deposit_status_display(),
        "due_at": appt.deposit_due_at.isoformat() if appt.deposit_due_at else None,
        "balance": str(max(appt.total - appt.deposit_amount, Decimal("0.00"))),
        "refund_hours": cfg.cancellation_min_hours,
    }
    if appt.deposit_status in (D.AWAITING, D.REPORTED) and cfg.pix_key:
        data["pix"] = {
            "code": brcode(key=cfg.pix_key, kind=cfg.pix_key_type, name=cfg.pix_holder_name, city=cfg.pix_city,
                           amount=appt.deposit_amount, txid=appt.code),
            "holder": cfg.pix_holder_name,
            "key_type": cfg.get_pix_key_type_display(),
        }
    return data


class PublicBookingView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_booking"

    @extend_schema(summary="Cria agendamento pela página pública", request=PublicBookingSerializer, responses=OpenApiTypes.OBJECT)
    @transaction.atomic
    def post(self, request, slug):
        t = get_public_tenant(slug)
        if not tenant_accepts_bookings(t):
            raise SubscriptionInactiveError("Este estabelecimento não está recebendo agendamentos online no momento.")
        s = PublicBookingSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        svcs = resolve_services(t, d["service_ids"], public=True)
        professional = None
        if d.get("professional_id"):
            professional = Professional.objects.filter(tenant=t, pk=d["professional_id"]).first()
            if professional is None:
                raise BusinessRuleError("Profissional inválido.")
        elif not engine.get_booking_settings(t).allow_any_professional:
            eligible = engine.eligible_professionals(t, svcs, public=True)
            if len(eligible) != 1:
                raise BusinessRuleError("Selecione um profissional.")
            professional = eligible[0]

        normalized = normalize_phone(d["phone"])
        customer = Customer.objects.select_for_update().filter(tenant=t, phone_normalized=normalized).first()
        if customer is None:
            customer = Customer.objects.create(tenant=t, name=d["name"].strip(), phone=d["phone"])
        appt, token = services.create_appointment(
            tenant=t,
            customer=customer,
            services=svcs,
            start_at=d["start_at"],
            professional=professional,
            source=Appointment.Source.ONLINE,
            customer_notes=d.get("notes", ""),
        )
        appt = Appointment.objects.select_related("tenant", "customer", "professional").prefetch_related("items").get(pk=appt.pk)
        return Response(public_appointment_payload(request, appt, token), status=status.HTTP_201_CREATED)


class _Credentials(serializers.Serializer):
    token = serializers.CharField(required=False, allow_blank=True, max_length=100)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=20)


def _find_public_appointment(tenant, code, creds: dict) -> Appointment:
    appt = (
        Appointment.objects.select_related("tenant", "customer", "professional")
        .prefetch_related("items")
        .filter(tenant=tenant, code=(code or "").upper())
        .first()
    )
    token, phone = (creds.get("token") or "").strip(), (creds.get("phone") or "").strip()
    ok = False
    if appt is not None:
        if token and appt.public_token_hash and hash_token(token) == appt.public_token_hash:
            ok = True
        elif phone and normalize_phone(phone) == appt.customer.phone_normalized:
            ok = True
    if not ok:
        from rest_framework.exceptions import NotFound

        raise NotFound(NOT_FOUND)
    return appt


class PublicAppointmentView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lookup"

    @extend_schema(summary="Consulta agendamento (token ou telefone)", parameters=[
        OpenApiParameter("token", str), OpenApiParameter("phone", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request, slug, code):
        t = get_public_tenant(slug)
        appt = _find_public_appointment(t, code, request.query_params)
        return Response(public_appointment_payload(request, appt))

    @extend_schema(summary="Consulta agendamento por código + telefone", operation_id="public_appointment_lookup", request=_Credentials, responses=OpenApiTypes.OBJECT)
    def post(self, request, slug, code):
        t = get_public_tenant(slug)
        appt = _find_public_appointment(t, code, request.data)
        return Response(public_appointment_payload(request, appt))


def _check_change_window(appt, kind: str):
    cfg = engine.get_booking_settings(appt.tenant)
    allowed = cfg.allow_customer_cancel if kind == "cancel" else cfg.allow_customer_reschedule
    if not allowed:
        raise BusinessRuleError("Este estabelecimento não permite esta alteração pela internet. Entre em contato.")
    if timezone.now() > appt.start_at - timedelta(hours=cfg.cancellation_min_hours):
        raise BusinessRuleError(
            f"Alterações só são permitidas até {cfg.cancellation_min_hours}h antes do horário. Entre em contato."
        )


class PublicCancelInput(_Credentials):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=300)


class PublicCancelView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lookup"
    Input = PublicCancelInput

    @extend_schema(summary="Cliente cancela o agendamento", request=PublicCancelInput, responses=OpenApiTypes.OBJECT)
    def post(self, request, slug, code):
        t = get_public_tenant(slug)
        s = self.Input(data=request.data)
        s.is_valid(raise_exception=True)
        appt = _find_public_appointment(t, code, s.validated_data)
        _check_change_window(appt, "cancel")
        if appt.status not in (S.PENDING, S.CONFIRMED):
            raise BusinessRuleError("Este agendamento não pode mais ser cancelado.")
        services.transition(appt, "cancel", actor_type="customer", reason=s.validated_data.get("reason") or "Cancelado pelo cliente")
        appt.refresh_from_db()
        return Response(public_appointment_payload(request, appt))


class PublicRescheduleInput(_Credentials):
    start_at = serializers.DateTimeField()
    professional_id = serializers.UUIDField(required=False, allow_null=True)


class PublicRescheduleView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_booking"
    Input = PublicRescheduleInput

    @extend_schema(summary="Cliente remarca o agendamento", request=PublicRescheduleInput, responses=OpenApiTypes.OBJECT)
    def post(self, request, slug, code):
        t = get_public_tenant(slug)
        if not tenant_accepts_bookings(t):
            raise SubscriptionInactiveError("Este estabelecimento não está recebendo agendamentos online no momento.")
        s = self.Input(data=request.data)
        s.is_valid(raise_exception=True)
        appt = _find_public_appointment(t, code, s.validated_data)
        _check_change_window(appt, "reschedule")
        prof = None
        if s.validated_data.get("professional_id"):
            prof = Professional.objects.filter(tenant=t, pk=s.validated_data["professional_id"]).first()
            if prof is None:
                raise BusinessRuleError("Profissional inválido.")
        services.reschedule(appt, start_at=s.validated_data["start_at"], professional=prof, actor_type="customer",
                            reason="Remarcado pelo cliente", public=True)
        appt = Appointment.objects.select_related("tenant", "customer", "professional").prefetch_related("items").get(pk=appt.pk)
        return Response(public_appointment_payload(request, appt))


class PublicCalendarView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lookup"

    @extend_schema(summary="Arquivo .ics para adicionar ao calendário", parameters=[OpenApiParameter("token", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request, slug, code):
        t = get_public_tenant(slug)
        appt = _find_public_appointment(t, code, request.query_params)
        fmt = "%Y%m%dT%H%M%SZ"
        names = ", ".join(i.name for i in appt.items.all())
        address = ", ".join(x for x in [t.address_line, t.address_city, t.address_state] if x)

        def esc(v: str) -> str:
            return v.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")

        ics = "\r\n".join(
            [
                "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tucano Dev//Tucano Agende//PT-BR", "METHOD:PUBLISH",
                "BEGIN:VEVENT",
                f"UID:{appt.code}@tucanoagende",
                f"DTSTAMP:{timezone.now().astimezone(_utc()).strftime(fmt)}",
                f"DTSTART:{appt.start_at.astimezone(_utc()).strftime(fmt)}",
                f"DTEND:{appt.end_at.astimezone(_utc()).strftime(fmt)}",
                f"SUMMARY:{esc(names)} — {esc(t.name)}",
                f"DESCRIPTION:{esc(f'Profissional: {appt.professional.public_name}. Código: {appt.code}')}",
                f"LOCATION:{esc(address)}",
                "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM",
                "END:VEVENT", "END:VCALENDAR", "",
            ]
        )
        response = HttpResponse(ics, content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="agendamento-{appt.code}.ics"'
        return response


def _utc():
    from datetime import UTC

    return UTC


class PublicDepositReportView(PublicBase):
    """Cliente avisa que já pagou o sinal via Pix."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lookup"

    @extend_schema(summary="Cliente informa o pagamento do sinal", request=_Credentials, responses=OpenApiTypes.OBJECT)
    def post(self, request, slug, code):
        t = get_public_tenant(slug)
        creds = _Credentials(data=request.data)
        creds.is_valid(raise_exception=True)
        appt = _find_public_appointment(t, code, creds.validated_data)
        services.report_deposit(appt)
        appt = Appointment.objects.select_related("tenant", "customer", "professional").prefetch_related("items").get(pk=appt.pk)
        return Response(public_appointment_payload(request, appt))
