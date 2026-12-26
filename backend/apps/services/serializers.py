from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer, TenantRelatedField
from apps.professionals.models import Professional

from .models import Service, ServiceCategory


class ServiceCategorySerializer(TenantModelSerializer):
    class Meta:
        model = ServiceCategory
        fields = ["id", "name", "icon", "sort_order"]

    def validate_name(self, value):
        qs = ServiceCategory.objects.filter(tenant=self.context["tenant"], name__iexact=value.strip())
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Já existe uma categoria com este nome.")
        return value.strip()


class ServiceSerializer(TenantModelSerializer):
    category_id = TenantRelatedField(
        source="category", queryset=ServiceCategory.objects.all(), required=False, allow_null=True
    )
    category_name = serializers.CharField(source="category.name", read_only=True, default=None)
    professional_ids = TenantRelatedField(
        source="professionals", many=True, queryset=Professional.objects.all(), required=False
    )

    class Meta:
        model = Service
        fields = [
            "id", "name", "description", "price", "duration_minutes", "buffer_before_minutes",
            "buffer_after_minutes", "image", "category_id", "category_name", "professional_ids", "is_active",
            "online_booking", "sort_order", "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_name(self, value):
        value = value.strip()
        qs = Service.objects.filter(tenant=self.context["tenant"], name__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Já existe um serviço com este nome.")
        return value
