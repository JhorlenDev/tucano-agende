from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer
from apps.core.utils import normalize_phone

from .models import Customer


class CustomerSerializer(TenantModelSerializer):
    total_spent = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, default=None)
    visits = serializers.IntegerField(read_only=True, default=None)
    no_shows = serializers.IntegerField(read_only=True, default=None)
    cancellations = serializers.IntegerField(read_only=True, default=None)
    last_visit = serializers.DateTimeField(read_only=True, default=None)
    next_visit = serializers.DateTimeField(read_only=True, default=None)

    class Meta:
        model = Customer
        fields = [
            "id", "name", "phone", "email", "birthday", "notes", "marketing_opt_in", "created_at",
            "total_spent", "visits", "no_shows", "cancellations", "last_visit", "next_visit", "anonymized_at",
        ]
        read_only_fields = ["id", "created_at", "anonymized_at"]

    def validate_phone(self, value):
        normalized = normalize_phone(value)
        if len(normalized) < 12 or len(normalized) > 13:
            raise serializers.ValidationError("Informe um telefone válido com DDD.")
        qs = Customer.objects.filter(tenant=self.context["tenant"], phone_normalized=normalized)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Já existe um cliente com este telefone.")
        return value
