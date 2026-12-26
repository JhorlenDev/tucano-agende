from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import TimeStampedModel

FEATURE_KEYS = {
    "reports": "Relatórios",
    "commissions": "Comissões",
    "notifications": "Notificações automáticas",
    "custom_branding": "Personalização ampliada (cores e capa)",
    "advanced_permissions": "Permissões avançadas",
    "receptionist": "Perfil de recepcionista",
    "exports": "Exportação CSV/PDF",
}


class Plan(TimeStampedModel):
    name = models.CharField(max_length=60)
    slug = models.SlugField(unique=True)
    description = models.CharField(max_length=300, blank=True)
    price_monthly = models.DecimalField(max_digits=10, decimal_places=2)
    max_professionals = models.PositiveIntegerField(default=1, help_text="0 = ilimitado")
    max_users = models.PositiveIntegerField(default=1, help_text="0 = ilimitado")
    features = models.JSONField(default=dict, blank=True)
    trial_days = models.PositiveSmallIntegerField(default=14)
    is_active = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        verbose_name = "plano"
        ordering = ["sort_order", "price_monthly"]

    def __str__(self):
        return self.name

    def has_feature(self, key: str) -> bool:
        return bool((self.features or {}).get(key))


class Subscription(TimeStampedModel):
    class Status(models.TextChoices):
        TRIALING = "trialing", "Em teste"
        ACTIVE = "active", "Ativa"
        PAST_DUE = "past_due", "Vencida (em tolerância)"
        SUSPENDED = "suspended", "Suspensa"
        CANCELLED = "cancelled", "Cancelada"

    tenant = models.OneToOneField("tenants.Tenant", on_delete=models.CASCADE, related_name="subscription")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.TRIALING)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    grace_days = models.PositiveSmallIntegerField(default=settings.SUBSCRIPTION_DEFAULT_GRACE_DAYS)
    price_override = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    suspended_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    gateway_customer_id = models.CharField(max_length=100, blank=True)
    gateway_subscription_id = models.CharField(max_length=100, blank=True)

    class Meta:
        verbose_name = "assinatura"

    def __str__(self):
        return f"{self.tenant} — {self.plan} ({self.status})"

    @property
    def monthly_price(self) -> Decimal:
        return self.price_override if self.price_override is not None else self.plan.price_monthly

    @property
    def due_at(self):
        return self.trial_ends_at if self.status == self.Status.TRIALING else self.current_period_end

    @property
    def grace_ends_at(self):
        return self.due_at + timedelta(days=self.grace_days) if self.due_at else None

    def compute_status(self, now=None) -> str:
        """Status derivado das datas (não altera suspensão/cancelamento manuais)."""
        now = now or timezone.now()
        if self.status in (self.Status.SUSPENDED, self.Status.CANCELLED):
            return self.status
        due = self.due_at
        if due is None or now <= due:
            return self.status if self.status != self.Status.PAST_DUE else self.Status.ACTIVE
        if now <= due + timedelta(days=self.grace_days):
            return self.Status.PAST_DUE
        return self.Status.SUSPENDED


class SubscriptionInvoice(TimeStampedModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pendente"
        PAID = "paid", "Paga"
        VOID = "void", "Cancelada"

    subscription = models.ForeignKey(Subscription, on_delete=models.CASCADE, related_name="invoices")
    reference_month = models.DateField(help_text="Primeiro dia do mês de referência")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    due_date = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    paid_at = models.DateTimeField(null=True, blank=True)
    payment_method = models.CharField(max_length=30, blank=True)
    notes = models.CharField(max_length=300, blank=True)
    registered_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        verbose_name = "mensalidade"
        ordering = ["-reference_month"]
        constraints = [
            models.UniqueConstraint(
                fields=["subscription", "reference_month"],
                condition=~models.Q(status="void"),
                name="uniq_invoice_per_month",
            )
        ]
