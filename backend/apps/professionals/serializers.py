from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer, TenantRelatedField
from apps.services.models import Service

from .models import Professional


class ProfessionalSerializer(TenantModelSerializer):
    service_ids = TenantRelatedField(
        source="services", many=True, queryset=Service.objects.all(), required=False
    )
    has_login = serializers.SerializerMethodField()
    public_name = serializers.CharField(read_only=True)

    class Meta:
        model = Professional
        fields = [
            "id", "name", "display_name", "public_name", "photo", "phone", "email", "specialties", "bio",
            "commission_type", "commission_value", "is_active", "accepts_online_booking", "sort_order",
            "service_ids", "has_login", "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_has_login(self, obj) -> bool:
        return obj.membership_id is not None

    def validate(self, attrs):
        ctype = attrs.get("commission_type", getattr(self.instance, "commission_type", "none"))
        value = attrs.get("commission_value", getattr(self.instance, "commission_value", 0))
        if ctype == Professional.CommissionType.PERCENT and value > 100:
            raise serializers.ValidationError({"commission_value": "O percentual não pode passar de 100%."})
        tenant = self.context["tenant"]
        name = attrs.get("name")
        if name:
            qs = Professional.objects.filter(tenant=tenant, name__iexact=name.strip())
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({"name": "Já existe um profissional com este nome."})
        return attrs
