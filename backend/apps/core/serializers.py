from rest_framework import serializers


class TenantRelatedField(serializers.PrimaryKeyRelatedField):
    """PK relacionada restrita ao tenant do contexto (impede referência cruzada)."""

    def get_queryset(self):
        qs = super().get_queryset()
        tenant = self.context.get("tenant") or getattr(self.context.get("request"), "tenant", None)
        if tenant is None:
            return qs.none()
        return qs.filter(tenant=tenant)


class TenantModelSerializer(serializers.ModelSerializer):
    """Serializer base: `tenant` nunca é gravável pelo cliente."""

    def get_fields(self):
        fields = super().get_fields()
        fields.pop("tenant", None)
        return fields
