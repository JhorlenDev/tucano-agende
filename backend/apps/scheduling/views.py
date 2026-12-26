from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.appointments.selectors import can_view_all, professional_of
from apps.audit.services import audit
from apps.core.views import TenantAPIView, TenantScopedViewSet
from apps.professionals.models import Professional

from . import engine
from .models import Holiday, TimeOff, WorkingHours
from .serializers import (
    AvailabilityQuerySerializer,
    HolidaySerializer,
    TimeOffSerializer,
    WeeklyWorkingHoursSerializer,
    WorkingHoursSerializer,
    resolve_services,
)


def can_manage_availability(membership, professional) -> bool:
    if membership.has_perm("availability.manage_all"):
        return True
    own = professional_of(membership)
    return bool(own and professional and own.pk == professional.pk and membership.has_perm("availability.manage_own"))


class WorkingHoursView(TenantAPIView):
    def _professional(self, request, pk):
        prof = Professional.objects.filter(tenant=request.tenant, pk=pk).first()
        if prof is None:
            from rest_framework.exceptions import NotFound

            raise NotFound()
        return prof

    @extend_schema(summary="Jornada semanal do profissional", responses=WorkingHoursSerializer(many=True))
    def get(self, request, professional_id):
        prof = self._professional(request, professional_id)
        rows = WorkingHours.objects.filter(tenant=request.tenant, professional=prof)
        return Response(WorkingHoursSerializer(rows, many=True).data)

    @extend_schema(
        summary="Substitui a jornada semanal do profissional (vazio = segue o horário do estabelecimento)",
        request=WeeklyWorkingHoursSerializer,
        responses=WorkingHoursSerializer(many=True),
    )
    @transaction.atomic
    def put(self, request, professional_id):
        prof = self._professional(request, professional_id)
        if not can_manage_availability(request.membership, prof):
            raise PermissionDenied("Você não pode alterar a disponibilidade deste profissional.")
        serializer = WeeklyWorkingHoursSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        WorkingHours.objects.filter(tenant=request.tenant, professional=prof).delete()
        WorkingHours.objects.bulk_create(
            [WorkingHours(tenant=request.tenant, professional=prof, **r) for r in serializer.validated_data["hours"]]
        )
        audit("availability.working_hours", request=request, entity=prof)
        rows = WorkingHours.objects.filter(tenant=request.tenant, professional=prof)
        return Response(WorkingHoursSerializer(rows, many=True).data)


class TimeOffViewSet(TenantScopedViewSet):
    queryset = TimeOff.objects.select_related("professional")
    serializer_class = TimeOffSerializer
    filterset_fields = ["professional", "kind"]
    ordering_fields = ["start_at"]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        qs = super().get_queryset()
        start, end = self.request.query_params.get("start"), self.request.query_params.get("end")
        if start:
            qs = qs.filter(end_at__gte=start)
        if end:
            qs = qs.filter(start_at__lte=end)
        if not can_view_all(self.request.membership):
            own = professional_of(self.request.membership)
            from django.db.models import Q

            qs = qs.filter(Q(professional=own) | Q(professional__isnull=True)) if own else qs.filter(professional__isnull=True)
        return qs

    def _check(self, professional):
        m = self.request.membership
        if professional is None:
            if not m.has_perm("availability.manage_all"):
                raise PermissionDenied("Somente quem gerencia a agenda geral pode bloquear o estabelecimento.")
        elif not (can_manage_availability(m, professional) or m.has_perm("agenda.view_all") and m.has_perm("agenda.manage")):
            raise PermissionDenied("Você não pode bloquear a agenda deste profissional.")

    def perform_create(self, serializer):
        self._check(serializer.validated_data.get("professional"))
        obj = serializer.save(tenant=self.request.tenant, created_by=self.request.user)
        audit("availability.time_off_created", request=self.request, entity=obj)

    def perform_update(self, serializer):
        self._check(serializer.instance.professional)
        if "professional" in serializer.validated_data:
            self._check(serializer.validated_data["professional"])
        serializer.save()

    def perform_destroy(self, instance):
        self._check(instance.professional)
        audit("availability.time_off_deleted", request=self.request, entity=instance)
        instance.delete()


class HolidayViewSet(TenantScopedViewSet):
    queryset = Holiday.objects.all()
    serializer_class = HolidaySerializer
    required_perms = {"write": "availability.manage_all"}
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]


class PanelAvailabilityView(TenantAPIView):
    """Horários livres para agendamento manual (sem antecedência mínima/limite de dias)."""

    @extend_schema(
        summary="Horários disponíveis (painel)",
        parameters=[
            OpenApiParameter("date", str, required=True),
            OpenApiParameter("services", str, required=True),
            OpenApiParameter("professional", str),
            OpenApiParameter("exclude_appointment", str),
        ], responses=OpenApiTypes.OBJECT)
    def get(self, request):
        q = AvailabilityQuerySerializer(data=request.query_params)
        q.is_valid(raise_exception=True)
        data = q.validated_data
        services = resolve_services(request.tenant, data["services"], public=False)
        return Response(availability_payload(request.tenant, services, data, public=False))


def availability_payload(tenant, services, data, *, public: bool):
    prof_param = (data.get("professional") or "any").strip()
    if prof_param and prof_param != "any":
        candidates = [p for p in engine.eligible_professionals(tenant, services, public=public) if str(p.pk) == prof_param]
    else:
        candidates = engine.eligible_professionals(tenant, services, public=public)
    tz = engine.tenant_tz(tenant)
    exclude = data.get("exclude_appointment")
    per_prof = []
    union: dict[str, list[str]] = {}
    for prof in candidates:
        slots = engine.available_slots(tenant, prof, services, data["date"], public=public, exclude_appointment_id=exclude)
        times = [s.astimezone(tz).strftime("%H:%M") for s in slots]
        per_prof.append({"professional_id": str(prof.pk), "name": prof.public_name, "slots": times})
        for s in slots:
            union.setdefault(s.astimezone(tz).isoformat(), []).append(str(prof.pk))
    bundle = engine.ServiceBundle.from_services(services)
    return {
        "date": data["date"].isoformat(),
        "timezone": str(tz),
        "duration_minutes": int(bundle.duration.total_seconds() // 60),
        "total_price": str(sum(s.price for s in services)),
        "professionals": per_prof,
        "slots": [
            {"start": k, "time": k[11:16], "professional_ids": v} for k, v in sorted(union.items())
        ],
    }
