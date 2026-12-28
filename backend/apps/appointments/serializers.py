from decimal import Decimal

from rest_framework import serializers

from apps.core.serializers import TenantRelatedField
from apps.customers.models import Customer
from apps.finance.models import Payment, PaymentMethod
from apps.professionals.models import Professional
from apps.services.models import Service

from . import state_machine
from .models import Appointment, AppointmentEvent, AppointmentItem


class _CustomerMini(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "name", "phone"]


class _ProfessionalMini(serializers.ModelSerializer):
    name = serializers.CharField(source="public_name")

    class Meta:
        model = Professional
        fields = ["id", "name"]


class AppointmentItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppointmentItem
        fields = ["id", "service", "name", "price", "duration_minutes"]


class AppointmentEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True, default=None)

    class Meta:
        model = AppointmentEvent
        fields = ["id", "action", "from_status", "to_status", "actor_name", "actor_type", "reason", "data", "created_at"]


class PaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True, default=None)

    class Meta:
        model = Payment
        fields = [
            "id", "method", "method_label", "amount", "status", "paid_at", "notes", "received_by_name",
            "refunded_at", "refund_reason", "is_deposit",
        ]


class AppointmentListSerializer(serializers.ModelSerializer):
    customer = _CustomerMini(read_only=True)
    professional = _ProfessionalMini(read_only=True)
    services = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    payment_status_label = serializers.CharField(source="get_payment_status_display", read_only=True)
    duration_minutes = serializers.IntegerField(read_only=True)
    balance_due = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    allowed_actions = serializers.SerializerMethodField()
    deposit_status_label = serializers.CharField(source="get_deposit_status_display", read_only=True)

    class Meta:
        model = Appointment
        fields = [
            "id", "code", "start_at", "end_at", "status", "status_label", "payment_status", "payment_status_label",
            "source", "customer", "professional", "services", "duration_minutes", "subtotal", "discount",
            "surcharge", "total", "amount_paid", "balance_due", "checked_in_at", "started_at", "finished_at",
            "internal_notes", "customer_notes", "allowed_actions",
            "deposit_amount", "deposit_status", "deposit_status_label", "deposit_due_at", "deposit_reported_at",
        ]

    def get_services(self, obj) -> list[str]:
        return [i.name for i in obj.items.all()]

    def get_allowed_actions(self, obj) -> list[str]:
        actions = state_machine.allowed_actions(obj.status)
        D = Appointment.DepositStatus
        if obj.status == "pending" and obj.deposit_status in (D.AWAITING, D.REPORTED):
            actions.append("confirm_deposit")
        if obj.deposit_status == D.REFUND_PENDING:
            actions.append("settle_deposit")
        return actions


class AppointmentDetailSerializer(AppointmentListSerializer):
    items = AppointmentItemSerializer(many=True, read_only=True)
    events = AppointmentEventSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)

    class Meta(AppointmentListSerializer.Meta):
        fields = AppointmentListSerializer.Meta.fields + [
            "items", "events", "payments", "completion_notes", "cancel_reason", "no_show_reason",
            "cancelled_at", "commission_amount", "reschedule_count", "created_at",
        ]


class NewCustomerSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(required=False, allow_blank=True)


class AppointmentCreateSerializer(serializers.Serializer):
    customer_id = TenantRelatedField(queryset=Customer.objects.all(), required=False, allow_null=True)
    new_customer = NewCustomerSerializer(required=False)
    professional_id = TenantRelatedField(queryset=Professional.objects.all(), required=False, allow_null=True)
    service_ids = TenantRelatedField(queryset=Service.objects.all(), many=True)
    start_at = serializers.DateTimeField()
    internal_notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate(self, attrs):
        if not attrs.get("customer_id") and not attrs.get("new_customer"):
            raise serializers.ValidationError({"customer_id": "Selecione ou cadastre um cliente."})
        if not attrs["service_ids"]:
            raise serializers.ValidationError({"service_ids": "Selecione ao menos um serviço."})
        return attrs


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=300)


class FinishSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    service_ids = TenantRelatedField(queryset=Service.objects.all(), many=True, required=False)
    discount = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, min_value=Decimal("0"))
    surcharge = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, min_value=Decimal("0"))


class RescheduleSerializer(serializers.Serializer):
    start_at = serializers.DateTimeField()
    professional_id = TenantRelatedField(queryset=Professional.objects.all(), required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=300)


class NotesSerializer(serializers.Serializer):
    internal_notes = serializers.CharField(allow_blank=True, max_length=2000)


class PaymentEntrySerializer(serializers.Serializer):
    method = serializers.ChoiceField(choices=PaymentMethod.choices)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))
    notes = serializers.CharField(required=False, allow_blank=True, max_length=300)


class RegisterPaymentsSerializer(serializers.Serializer):
    payments = PaymentEntrySerializer(many=True, min_length=1, max_length=5)


class SettleDepositSerializer(serializers.Serializer):
    refund = serializers.BooleanField()
    reason = serializers.CharField(required=False, allow_blank=True, max_length=300)
