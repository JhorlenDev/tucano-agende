from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TenantModel


class PaymentMethod(models.TextChoices):
    PIX = "pix", "Pix"
    CASH = "cash", "Dinheiro"
    CREDIT = "credit_card", "Cartão de crédito"
    DEBIT = "debit_card", "Cartão de débito"
    OTHER = "other", "Outros"


class Payment(TenantModel):
    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Recebido"
        REFUNDED = "refunded", "Estornado"

    appointment = models.ForeignKey(
        "appointments.Appointment", null=True, blank=True, on_delete=models.PROTECT, related_name="payments"
    )
    method = models.CharField(max_length=12, choices=PaymentMethod.choices)
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CONFIRMED)
    paid_at = models.DateTimeField()
    notes = models.CharField(max_length=300, blank=True)
    received_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    refunded_at = models.DateTimeField(null=True, blank=True)
    refunded_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    refund_reason = models.CharField(max_length=300, blank=True)
    is_deposit = models.BooleanField("sinal do agendamento", default=False)

    class Meta:
        verbose_name = "pagamento"
        ordering = ["-paid_at"]
        indexes = [models.Index(fields=["tenant", "paid_at"])]


class Expense(TenantModel):
    class Category(models.TextChoices):
        RENT = "rent", "Aluguel"
        SUPPLIES = "supplies", "Produtos e materiais"
        UTILITIES = "utilities", "Contas (água, luz, internet)"
        SALARY = "salary", "Salários e comissões"
        MARKETING = "marketing", "Marketing"
        TAXES = "taxes", "Impostos"
        OTHER = "other", "Outros"

    description = models.CharField(max_length=200)
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.OTHER)
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    date = models.DateField()
    is_paid = models.BooleanField(default=True)
    method = models.CharField(max_length=12, choices=PaymentMethod.choices, blank=True)
    notes = models.CharField(max_length=300, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "despesa"
        ordering = ["-date"]
