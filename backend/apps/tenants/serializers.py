import re
from datetime import time
from zoneinfo import available_timezones

from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers

from apps.core.serializers import ClearableImagesMixin, TenantModelSerializer

from .models import RESERVED_SLUGS, BookingSettings, BusinessHours, Membership, Role, Segment, Tenant
from .permissions import PERMISSIONS, effective_permissions


def contrast_with_white(hex_color: str) -> float:
    """Razão de contraste (WCAG) entre a cor e o branco."""
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    luminance = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
    return 1.05 / (luminance + 0.05)


def validate_brand_color(value: str) -> str:
    # A cor é usada em botões com texto branco e em textos sobre fundo branco: muito clara fica ilegível.
    if value and re.fullmatch(r"#[0-9a-fA-F]{6}", value) and contrast_with_white(value) < 3:
        raise serializers.ValidationError("Cor muito clara: textos e botões ficariam ilegíveis. Escolha um tom mais escuro.")
    return value


def validate_slug_value(value: str, instance=None) -> str:
    value = slugify(value or "")[:60]
    if len(value) < 3:
        raise serializers.ValidationError("O link deve ter pelo menos 3 caracteres.")
    if value in RESERVED_SLUGS:
        raise serializers.ValidationError("Este link é reservado. Escolha outro.")
    qs = Tenant.objects.filter(slug=value)
    if instance is not None:
        qs = qs.exclude(pk=instance.pk)
    if qs.exists():
        raise serializers.ValidationError("Este link já está em uso. Escolha outro.")
    return value


class TenantSerializer(ClearableImagesMixin, serializers.ModelSerializer):
    public_url = serializers.CharField(read_only=True)
    segment_label = serializers.CharField(source="get_segment_display", read_only=True)

    class Meta:
        model = Tenant
        fields = [
            "id", "name", "slug", "segment", "segment_label", "operation_mode", "description", "logo", "cover",
            "primary_color", "phone", "whatsapp", "email", "instagram", "facebook", "tiktok", "website", "address_line", "address_city",
            "address_state", "address_zip", "timezone", "public_page_enabled", "onboarding_completed", "public_url",
        ]
        read_only_fields = ["id", "onboarding_completed", "public_url"]

    def validate_slug(self, value):
        return validate_slug_value(value, self.instance)

    def validate_primary_color(self, value):
        return validate_brand_color(value)

    def validate_timezone(self, value):
        if value not in available_timezones():
            raise serializers.ValidationError("Fuso horário inválido.")
        return value


class BookingSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BookingSettings
        exclude = ["id", "tenant", "created_at", "updated_at"]

    def validate(self, attrs):
        from apps.core.pix import validate_key

        merged = {f: attrs.get(f, getattr(self.instance, f, None)) for f in (
            "deposit_enabled", "pix_key_type", "pix_key", "pix_holder_name", "pix_city")}
        if merged["deposit_enabled"]:
            errors = {}
            if not merged["pix_key_type"]:
                errors["pix_key_type"] = "Escolha o tipo da chave Pix."
            else:
                err = validate_key(merged["pix_key"] or "", merged["pix_key_type"])
                if err:
                    errors["pix_key"] = err
            if not (merged["pix_holder_name"] or "").strip():
                errors["pix_holder_name"] = "Informe o nome do titular (aparece para o cliente no Pix)."
            if not (merged["pix_city"] or "").strip():
                errors["pix_city"] = "Informe a cidade do titular."
            if errors:
                raise serializers.ValidationError(errors)
        return attrs


class BusinessHoursSerializer(TenantModelSerializer):
    class Meta:
        model = BusinessHours
        fields = ["id", "weekday", "start_time", "end_time"]

    def validate(self, attrs):
        if attrs["end_time"] <= attrs["start_time"]:
            raise serializers.ValidationError("O horário final deve ser depois do inicial.")
        return attrs


class WeeklyHoursSerializer(serializers.Serializer):
    """Substitui a semana inteira de uma vez (validação de sobreposição)."""

    hours = BusinessHoursSerializer(many=True)

    def validate_hours(self, rows):
        by_day: dict[int, list] = {}
        for r in rows:
            if r["end_time"] <= r["start_time"]:
                raise serializers.ValidationError("O horário final deve ser depois do inicial.")
            by_day.setdefault(r["weekday"], []).append((r["start_time"], r["end_time"]))
        for spans in by_day.values():
            spans.sort()
            for (_s1, e1), (s2, _e2) in zip(spans, spans[1:], strict=False):
                if s2 < e1:
                    raise serializers.ValidationError("Há intervalos sobrepostos no mesmo dia.")
        return rows


class MembershipSummarySerializer(serializers.ModelSerializer):
    tenant_id = serializers.UUIDField(source="tenant.id")
    tenant_name = serializers.CharField(source="tenant.name")
    tenant_slug = serializers.CharField(source="tenant.slug")

    class Meta:
        model = Membership
        fields = ["id", "role", "tenant_id", "tenant_name", "tenant_slug"]


class TeamMemberSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    effective_permissions = serializers.SerializerMethodField()
    professional_id = serializers.SerializerMethodField()

    class Meta:
        model = Membership
        fields = [
            "id", "role", "permissions", "is_active", "email", "full_name", "phone", "effective_permissions",
            "professional_id", "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_effective_permissions(self, obj) -> list[str]:
        return effective_permissions(obj)

    def get_professional_id(self, obj) -> str | None:
        prof = getattr(obj, "professional", None)
        return str(prof.pk) if prof else None

    def validate_permissions(self, value):
        if not isinstance(value, dict) or any(k not in PERMISSIONS or not isinstance(v, bool) for k, v in value.items()):
            raise serializers.ValidationError("Permissões inválidas.")
        return value

    def validate_role(self, value):
        if value == Role.OWNER:
            raise serializers.ValidationError("Não é possível atribuir o papel de proprietário por aqui.")
        return value


class TeamInviteSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=[Role.PROFESSIONAL, Role.RECEPTIONIST])
    password = serializers.CharField(write_only=True, min_length=8, required=False, allow_blank=True)
    professional_id = serializers.UUIDField(required=False, allow_null=True)
    create_professional = serializers.BooleanField(default=False)


# ------------------------------------------------------------------- onboarding
class OnboardingServiceSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    duration_minutes = serializers.IntegerField(min_value=5, max_value=720)
    category = serializers.CharField(max_length=60, required=False, allow_blank=True)


class OnboardingHoursSerializer(serializers.Serializer):
    weekday = serializers.IntegerField(min_value=0, max_value=6)
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()


class OnboardingSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    slug = serializers.CharField(max_length=60, required=False, allow_blank=True)
    segment = serializers.ChoiceField(choices=Segment.choices)
    operation_mode = serializers.ChoiceField(choices=Tenant.Mode.choices)
    owner_is_professional = serializers.BooleanField(default=True)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    whatsapp = serializers.CharField(max_length=20, required=False, allow_blank=True)
    description = serializers.CharField(max_length=600, required=False, allow_blank=True)
    primary_color = serializers.RegexField(r"^#[0-9a-fA-F]{6}$", required=False, validators=[validate_brand_color])
    address_line = serializers.CharField(max_length=200, required=False, allow_blank=True)
    address_city = serializers.CharField(max_length=80, required=False, allow_blank=True)
    address_state = serializers.CharField(max_length=2, required=False, allow_blank=True)
    timezone = serializers.CharField(max_length=64, required=False, default="America/Sao_Paulo")
    slot_interval_minutes = serializers.ChoiceField(choices=[5, 10, 15, 20, 30, 60], default=30)
    services = OnboardingServiceSerializer(many=True, min_length=1)
    business_hours = OnboardingHoursSerializer(many=True, min_length=1)

    def validate_slug(self, value):
        return validate_slug_value(value) if value else value

    def validate_timezone(self, value):
        if value not in available_timezones():
            raise serializers.ValidationError("Fuso horário inválido.")
        return value

    def validate_services(self, rows):
        names = [r["name"].strip().lower() for r in rows]
        if len(names) != len(set(names)):
            raise serializers.ValidationError("Há serviços com nomes repetidos.")
        return rows

    def validate_business_hours(self, rows):
        WeeklyHoursSerializer().validate_hours(rows)
        return rows

    def _unique_slug(self, base: str) -> str:
        base = slugify(base)[:50] or "meu-negocio"
        if len(base) < 3:
            base = f"{base}-agenda"
        slug, n = base, 2
        while slug in RESERVED_SLUGS or Tenant.objects.filter(slug=slug).exists():
            slug = f"{base}-{n}"
            n += 1
        return slug

    @transaction.atomic
    def create(self, data):
        from apps.notifications.services import get_settings as notification_settings
        from apps.professionals.models import Professional
        from apps.services.models import Service, ServiceCategory
        from apps.subscriptions.services import start_trial

        user = self.context["request"].user
        tenant = Tenant.objects.create(
            name=data["name"].strip(),
            slug=data.get("slug") or self._unique_slug(data["name"]),
            segment=data["segment"],
            operation_mode=data["operation_mode"],
            phone=data.get("phone", ""),
            whatsapp=data.get("whatsapp", "") or data.get("phone", ""),
            description=data.get("description", ""),
            primary_color=data.get("primary_color") or "#059669",
            address_line=data.get("address_line", ""),
            address_city=data.get("address_city", ""),
            address_state=data.get("address_state", "").upper(),
            timezone=data.get("timezone") or "America/Sao_Paulo",
            onboarding_completed=True,
        )
        BookingSettings.objects.create(tenant=tenant, slot_interval_minutes=data["slot_interval_minutes"])
        notification_settings(tenant)
        membership = Membership.objects.create(user=user, tenant=tenant, role=Role.OWNER)
        start_trial(tenant)

        for row in data["business_hours"]:
            BusinessHours.objects.create(tenant=tenant, **row)

        professional = None
        if data["operation_mode"] == Tenant.Mode.SOLO or data.get("owner_is_professional"):
            professional = Professional.objects.create(
                tenant=tenant, membership=membership, name=user.full_name, phone=user.phone, email=user.email
            )

        categories: dict[str, ServiceCategory] = {}
        for i, row in enumerate(data["services"]):
            cat = None
            cat_name = (row.get("category") or "").strip()
            if cat_name:
                key = cat_name.lower()
                if key not in categories:
                    categories[key] = ServiceCategory.objects.create(tenant=tenant, name=cat_name)
                cat = categories[key]
            service = Service.objects.create(
                tenant=tenant,
                name=row["name"].strip(),
                price=row["price"],
                duration_minutes=row["duration_minutes"],
                category=cat,
                sort_order=i,
            )
            if professional:
                service.professionals.add(professional)
        return tenant


DEFAULT_WEEK = [
    {"weekday": d, "start_time": time(9), "end_time": time(18)} for d in range(0, 5)
] + [{"weekday": 5, "start_time": time(9), "end_time": time(13)}]
