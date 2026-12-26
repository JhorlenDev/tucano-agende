from rest_framework import serializers

from apps.appointments.serializers import PaymentSerializer
from apps.core.serializers import TenantModelSerializer

from .models import Expense, Payment


class PaymentListSerializer(PaymentSerializer):
    appointment_code = serializers.CharField(source="appointment.code", read_only=True, default=None)
    customer_name = serializers.CharField(source="appointment.customer.name", read_only=True, default=None)
    professional_name = serializers.CharField(source="appointment.professional.public_name", read_only=True, default=None)

    class Meta(PaymentSerializer.Meta):
        model = Payment
        fields = PaymentSerializer.Meta.fields + ["appointment", "appointment_code", "customer_name", "professional_name"]


class ExpenseSerializer(TenantModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = Expense
        fields = ["id", "description", "category", "category_label", "amount", "date", "is_paid", "method", "notes", "created_at"]
        read_only_fields = ["id", "created_at"]


class RefundSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)
