import json
import secrets

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.audit.services import audit
from apps.core.exceptions import BusinessRuleError
from apps.core.views import TenantAPIView, TenantContextMixin
from apps.scheduling.engine import get_booking_settings

from .models import BusinessHours, Membership, Role
from .permissions import PERMISSIONS
from .serializers import (
    BookingSettingsSerializer,
    BusinessHoursSerializer,
    OnboardingSerializer,
    TeamInviteSerializer,
    TeamMemberSerializer,
    TenantSerializer,
    WeeklyHoursSerializer,
    validate_slug_value,
)


class OnboardingView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(summary="Cria o estabelecimento (onboarding completo)", request=OnboardingSerializer, responses=TenantSerializer)
    def post(self, request):
        serializer = OnboardingSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        tenant = serializer.save()
        audit("tenant.created", request=request, tenant=tenant, entity=tenant)
        return Response(TenantSerializer(tenant, context={"request": request}).data, status=status.HTTP_201_CREATED)


class SlugAvailabilityView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(summary="Verifica se um link está disponível", parameters=[OpenApiParameter("slug", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from apps.core.tenancy import attach_tenant

        membership = attach_tenant(request)
        instance = membership.tenant if membership else None
        try:
            slug = validate_slug_value(request.query_params.get("slug", ""), instance)
        except serializers.ValidationError as exc:
            return Response({"available": False, "message": exc.detail[0] if exc.detail else ""})
        return Response({"available": True, "slug": slug})


class CurrentTenantView(TenantAPIView):
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    required_perms = {"write": "settings.manage"}

    @extend_schema(summary="Dados do estabelecimento atual", responses=TenantSerializer)
    def get(self, request):
        return Response(TenantSerializer(request.tenant, context={"request": request}).data)

    @extend_schema(summary="Atualiza dados e página pública", request=TenantSerializer, responses=TenantSerializer)
    def patch(self, request):
        from apps.subscriptions.services import has_feature

        if ("cover" in request.data or "primary_color" in request.data) and not has_feature(
            request.tenant, "custom_branding"
        ):
            current = request.tenant.primary_color
            if request.data.get("cover") or request.data.get("primary_color", current) != current:
                raise BusinessRuleError(
                    "Personalização de cores e capa não está incluída no seu plano.", code="plan_feature", status_code=403
                )
        serializer = TenantSerializer(request.tenant, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit("tenant.updated", request=request, entity=request.tenant, data={"fields": sorted(request.data.keys())})
        return Response(serializer.data)


class BookingSettingsView(TenantAPIView):
    required_perms = {"write": "settings.manage"}

    @extend_schema(summary="Regras de agendamento", responses=BookingSettingsSerializer)
    def get(self, request):
        return Response(BookingSettingsSerializer(get_booking_settings(request.tenant)).data)

    @extend_schema(summary="Atualiza regras de agendamento", request=BookingSettingsSerializer, responses=BookingSettingsSerializer)
    def patch(self, request):
        serializer = BookingSettingsSerializer(get_booking_settings(request.tenant), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit("tenant.booking_settings", request=request, data=serializer.validated_data and {
            k: str(v) for k, v in serializer.validated_data.items()
        })
        return Response(serializer.data)


class BusinessHoursView(TenantAPIView):
    required_perms = {"write": "settings.manage"}

    @extend_schema(summary="Horário de funcionamento", responses=BusinessHoursSerializer(many=True))
    def get(self, request):
        return Response(BusinessHoursSerializer(BusinessHours.objects.filter(tenant=request.tenant), many=True).data)

    @extend_schema(summary="Substitui o horário semanal", request=WeeklyHoursSerializer, responses=BusinessHoursSerializer(many=True))
    @transaction.atomic
    def put(self, request):
        serializer = WeeklyHoursSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        BusinessHours.objects.filter(tenant=request.tenant).delete()
        rows = [BusinessHours(tenant=request.tenant, **r) for r in serializer.validated_data["hours"]]
        BusinessHours.objects.bulk_create(rows)
        audit("tenant.business_hours", request=request)
        return Response(BusinessHoursSerializer(BusinessHours.objects.filter(tenant=request.tenant), many=True).data)


class PermissionCatalogView(TenantAPIView):
    @extend_schema(summary="Catálogo de permissões disponíveis", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from .permissions import ROLE_DEFAULTS

        return Response(
            {
                "permissions": [{"code": k, "label": v} for k, v in PERMISSIONS.items()],
                "defaults": {role: sorted(codes) for role, codes in ROLE_DEFAULTS.items()},
            }
        )


class TeamViewSet(TenantContextMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = TeamMemberSerializer
    required_perms = {"read": "team.manage", "write": "team.manage"}
    http_method_names = ["get", "post", "patch"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Membership.objects.none()
        return Membership.objects.filter(tenant=self.request.tenant).select_related("user").order_by("created_at")

    @extend_schema(summary="Adiciona membro à equipe", request=TeamInviteSerializer, responses=TeamMemberSerializer)
    @transaction.atomic
    def create(self, request):
        from apps.professionals.models import Professional
        from apps.subscriptions.services import check_professional_limit, check_user_limit, require_feature

        serializer = TeamInviteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        tenant = request.tenant
        if data["role"] == Role.RECEPTIONIST:
            require_feature(tenant, "receptionist", "perfil de recepcionista")
        check_user_limit(tenant)

        email = data["email"].lower()
        user = User.objects.filter(email__iexact=email).first()
        temp_password = None
        if user is None:
            temp_password = data.get("password") or secrets.token_urlsafe(9)
            user = User.objects.create_user(
                email=email, password=temp_password, full_name=data["full_name"], phone=data.get("phone", "")
            )
        if Membership.objects.filter(user=user, tenant=tenant).exists():
            raise BusinessRuleError("Este usuário já faz parte da equipe.", status_code=409)
        membership = Membership.objects.create(user=user, tenant=tenant, role=data["role"])

        if data["role"] == Role.PROFESSIONAL:
            prof = None
            if data.get("professional_id"):
                prof = Professional.objects.filter(tenant=tenant, pk=data["professional_id"], membership__isnull=True).first()
                if prof is None:
                    raise BusinessRuleError("Profissional inválido ou já vinculado.")
            elif data.get("create_professional"):
                check_professional_limit(tenant)
                prof = Professional.objects.create(
                    tenant=tenant, name=data["full_name"], email=email, phone=data.get("phone", "")
                )
            if prof:
                prof.membership = membership
                prof.save(update_fields=["membership", "updated_at"])

        audit("team.member_added", request=request, entity=membership, data={"role": data["role"], "email": email})
        out = TeamMemberSerializer(membership).data
        out["temporary_password"] = temp_password
        return Response(out, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        from apps.subscriptions.services import require_feature

        instance = serializer.instance
        if instance.role == Role.OWNER:
            raise BusinessRuleError("O proprietário não pode ser alterado por aqui.", status_code=403)
        if "permissions" in serializer.validated_data and serializer.validated_data["permissions"]:
            require_feature(self.request.tenant, "advanced_permissions", "permissões avançadas")
        if serializer.validated_data.get("role") == Role.RECEPTIONIST:
            require_feature(self.request.tenant, "receptionist", "perfil de recepcionista")
        membership = serializer.save()
        audit("team.member_updated", request=self.request, entity=membership, data={
            "role": membership.role, "is_active": membership.is_active, "permissions": membership.permissions
        })


class DataExportView(TenantAPIView):
    required_perms = {"read": "team.manage"}

    @extend_schema(summary="Exporta todos os dados do estabelecimento (LGPD)", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        from apps.appointments.models import Appointment
        from apps.customers.models import Customer
        from apps.finance.models import Expense, Payment
        from apps.professionals.models import Professional
        from apps.services.models import Service

        t = request.tenant
        payload = {
            "exported_at": timezone.now(),
            "tenant": TenantSerializer(t, context={"request": request}).data,
            "professionals": list(Professional.objects.filter(tenant=t).values(
                "id", "name", "phone", "email", "specialties", "commission_type", "commission_value", "is_active")),
            "services": list(Service.objects.filter(tenant=t).values(
                "id", "name", "price", "duration_minutes", "is_active")),
            "customers": list(Customer.objects.filter(tenant=t).values(
                "id", "name", "phone", "email", "birthday", "notes", "created_at")),
            "appointments": list(Appointment.objects.filter(tenant=t).values(
                "id", "code", "customer_id", "professional_id", "start_at", "end_at", "status", "payment_status",
                "total", "amount_paid", "created_at")),
            "payments": list(Payment.objects.filter(tenant=t).values(
                "id", "appointment_id", "method", "amount", "status", "paid_at")),
            "expenses": list(Expense.objects.filter(tenant=t).values("id", "description", "category", "amount", "date")),
        }
        audit("tenant.data_export", request=request)
        response = HttpResponse(json.dumps(payload, cls=DjangoJSONEncoder, ensure_ascii=False, indent=2),
                                content_type="application/json; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="tucano-agende-{t.slug}.json"'
        return response
