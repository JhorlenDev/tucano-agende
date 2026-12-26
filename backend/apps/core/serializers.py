from django.db import models
from rest_framework import serializers
from rest_framework.utils import html


class ClearableImageField(serializers.ImageField):
    """ImageField que aceita string vazia (multipart ou JSON) para remover a imagem.

    O DRF ignora `""` em atualizações parciais de campos não obrigatórios; aqui o valor vazio
    significa explicitamente "remover".
    """

    def get_value(self, dictionary):
        if self.field_name in dictionary:
            raw = dictionary.get(self.field_name)
            if raw == "" or (raw is None and not html.is_html_input(dictionary)):
                return ""
        return super().get_value(dictionary)

    def validate_empty_values(self, data):
        if data == "" and not self.required:
            return (True, "")
        return super().validate_empty_values(data)


class ClearableImagesMixin:
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.ImageField: ClearableImageField,
    }


class TenantRelatedField(serializers.PrimaryKeyRelatedField):
    """PK relacionada restrita ao tenant do contexto (impede referência cruzada)."""

    def get_queryset(self):
        qs = super().get_queryset()
        tenant = self.context.get("tenant") or getattr(self.context.get("request"), "tenant", None)
        if tenant is None:
            return qs.none()
        return qs.filter(tenant=tenant)


class TenantModelSerializer(ClearableImagesMixin, serializers.ModelSerializer):
    """Serializer base: `tenant` nunca é gravável pelo cliente."""

    def get_fields(self):
        fields = super().get_fields()
        fields.pop("tenant", None)
        return fields
