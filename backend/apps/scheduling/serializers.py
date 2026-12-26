from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer, TenantRelatedField
from apps.professionals.models import Professional
from apps.services.models import Service

from .models import Holiday, TimeOff, WorkingHours


class WorkingHoursSerializer(TenantModelSerializer):
    class Meta:
        model = WorkingHours
        fields = ["id", "weekday", "start_time", "end_time"]


class WeeklyWorkingHoursSerializer(serializers.Serializer):
    hours = WorkingHoursSerializer(many=True)

    def validate_hours(self, rows):
        from apps.tenants.serializers import WeeklyHoursSerializer

        return WeeklyHoursSerializer().validate_hours(rows)


class TimeOffSerializer(TenantModelSerializer):
    professional_id = TenantRelatedField(
        source="professional", queryset=Professional.objects.all(), required=False, allow_null=True
    )
    professional_name = serializers.CharField(source="professional.public_name", read_only=True, default=None)

    class Meta:
        model = TimeOff
        fields = ["id", "professional_id", "professional_name", "kind", "start_at", "end_at", "reason", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        start = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end = attrs.get("end_at", getattr(self.instance, "end_at", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_at": "O fim deve ser depois do início."})
        return attrs


class HolidaySerializer(TenantModelSerializer):
    class Meta:
        model = Holiday
        fields = ["id", "date", "name", "closed"]

    def validate_date(self, value):
        qs = Holiday.objects.filter(tenant=self.context["tenant"], date=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Já existe um feriado nesta data.")
        return value


class AvailabilityQuerySerializer(serializers.Serializer):
    date = serializers.DateField()
    services = serializers.CharField(help_text="UUIDs dos serviços separados por vírgula")
    professional = serializers.CharField(required=False, allow_blank=True, help_text="UUID ou 'any'")
    exclude_appointment = serializers.UUIDField(required=False)

    def validate_services(self, value):
        import uuid

        try:
            ids = [uuid.UUID(v.strip()) for v in value.split(",") if v.strip()]
        except ValueError:
            raise serializers.ValidationError("Serviços inválidos.")
        if not ids or len(ids) > 10:
            raise serializers.ValidationError("Selecione de 1 a 10 serviços.")
        return ids


def resolve_services(tenant, ids, *, public: bool):
    qs = Service.objects.filter(tenant=tenant, pk__in=ids, is_active=True)
    if public:
        qs = qs.filter(online_booking=True)
    services = list(qs)
    if len(services) != len(set(ids)):
        raise serializers.ValidationError({"services": "Um ou mais serviços estão indisponíveis."})
    order = {sid: i for i, sid in enumerate(ids)}
    return sorted(services, key=lambda s: order[s.pk])
