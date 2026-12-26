from rest_framework import serializers

from .models import FEATURE_KEYS, Plan, Subscription, SubscriptionInvoice


class PlanSerializer(serializers.ModelSerializer):
    feature_labels = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = [
            "id", "name", "slug", "description", "price_monthly", "max_professionals", "max_users", "features",
            "feature_labels", "trial_days", "is_active", "is_default", "sort_order",
        ]

    def get_feature_labels(self, obj) -> list[str]:
        return [label for key, label in FEATURE_KEYS.items() if (obj.features or {}).get(key)]

    def validate_features(self, value):
        if not isinstance(value, dict) or any(k not in FEATURE_KEYS for k in value):
            raise serializers.ValidationError(f"Recursos válidos: {', '.join(FEATURE_KEYS)}")
        return {k: bool(v) for k, v in value.items()}


class InvoiceSerializer(serializers.ModelSerializer):
    tenant_name = serializers.CharField(source="subscription.tenant.name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = SubscriptionInvoice
        fields = [
            "id", "subscription", "tenant_name", "reference_month", "amount", "due_date", "status", "status_label",
            "paid_at", "payment_method", "notes", "created_at",
        ]
        read_only_fields = ["id", "status", "paid_at", "created_at"]


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)
    plan_id = serializers.PrimaryKeyRelatedField(source="plan", queryset=Plan.objects.all(), write_only=True, required=False)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    effective_status = serializers.SerializerMethodField()
    monthly_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    due_at = serializers.DateTimeField(read_only=True)
    grace_ends_at = serializers.DateTimeField(read_only=True)
    tenant_name = serializers.CharField(source="tenant.name", read_only=True)
    tenant_id = serializers.UUIDField(source="tenant.id", read_only=True)

    class Meta:
        model = Subscription
        fields = [
            "id", "tenant_id", "tenant_name", "plan", "plan_id", "status", "status_label", "effective_status",
            "trial_ends_at", "current_period_end", "grace_days", "price_override", "monthly_price", "due_at",
            "grace_ends_at", "cancelled_at", "suspended_at", "notes",
        ]
        read_only_fields = ["id", "status", "cancelled_at", "suspended_at"]

    def get_effective_status(self, obj) -> str:
        return obj.compute_status()


def subscription_summary(tenant) -> dict | None:
    from .services import get_subscription, tenant_can_write

    sub = get_subscription(tenant)
    if sub is None:
        return None
    status = sub.compute_status()
    return {
        "status": status,
        "status_label": Subscription.Status(status).label,
        "plan": sub.plan.name,
        "plan_slug": sub.plan.slug,
        "features": {k: bool((sub.plan.features or {}).get(k)) for k in FEATURE_KEYS},
        "max_professionals": sub.plan.max_professionals,
        "due_at": sub.due_at,
        "grace_ends_at": sub.grace_ends_at,
        "read_only": not tenant_can_write(tenant),
    }
