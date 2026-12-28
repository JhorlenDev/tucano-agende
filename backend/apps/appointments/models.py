from decimal import Decimal

from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import DateTimeRangeField, RangeBoundary, RangeOperators
from django.db import models

from apps.core.models import TenantModel


class TsTzRange(models.Func):
    function = "TSTZRANGE"
    output_field = DateTimeRangeField()


class AppointmentStatus(models.TextChoices):
    PENDING = "pending", "Pendente de confirmação"
    CONFIRMED = "confirmed", "Confirmado"
    WAITING = "waiting", "Aguardando atendimento"
    IN_PROGRESS = "in_progress", "Em atendimento"
    COMPLETED = "completed", "Finalizado"
    NO_SHOW = "no_show", "Ausente"
    CANCELLED = "cancelled", "Cancelado"


ACTIVE_STATUSES = [
    AppointmentStatus.PENDING,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.WAITING,
    AppointmentStatus.IN_PROGRESS,
    AppointmentStatus.COMPLETED,
]


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pendente"
    PARTIAL = "partial", "Parcialmente pago"
    PAID = "paid", "Pago"
    REFUNDED = "refunded", "Estornado"


class Appointment(TenantModel):
    class Source(models.TextChoices):
        ONLINE = "online", "Página pública"
        PANEL = "panel", "Painel"

    code = models.CharField(max_length=12, unique=True)
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT, related_name="appointments")
    professional = models.ForeignKey(
        "professionals.Professional", on_delete=models.PROTECT, related_name="appointments"
    )
    start_at = models.DateTimeField(db_index=True)
    end_at = models.DateTimeField()
    # bloco efetivamente ocupado (inclui buffers antes/depois)
    block_start = models.DateTimeField()
    block_end = models.DateTimeField()
    status = models.CharField(max_length=12, choices=AppointmentStatus.choices, default=AppointmentStatus.CONFIRMED)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.PANEL)

    subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    surcharge = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    total = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    commission_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    customer_notes = models.CharField("observação do cliente", max_length=500, blank=True)
    internal_notes = models.TextField("observações internas", blank=True, max_length=2000)
    completion_notes = models.TextField(blank=True, max_length=2000)

    checked_in_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=300, blank=True)
    no_show_reason = models.CharField(max_length=300, blank=True)
    reschedule_count = models.PositiveSmallIntegerField(default=0)

    public_token_hash = models.CharField(max_length=64, blank=True, db_index=True)

    class DepositStatus(models.TextChoices):
        NONE = "", "Sem sinal"
        AWAITING = "awaiting", "Aguardando sinal"
        REPORTED = "reported", "Cliente informou o pagamento"
        CONFIRMED = "confirmed", "Sinal recebido"
        EXPIRED = "expired", "Sinal não pago no prazo"
        REFUND_PENDING = "refund_pending", "Sinal a devolver"
        REFUNDED = "refunded", "Sinal devolvido"
        FORFEITED = "forfeited", "Sinal retido"

    deposit_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    deposit_status = models.CharField(max_length=16, choices=DepositStatus.choices, default="", blank=True, db_index=True)
    deposit_due_at = models.DateTimeField(null=True, blank=True)
    deposit_reported_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = "agendamento"
        verbose_name_plural = "agendamentos"
        ordering = ["start_at"]
        indexes = [
            models.Index(fields=["tenant", "start_at"]),
            models.Index(fields=["tenant", "professional", "start_at"]),
            models.Index(fields=["tenant", "status"]),
        ]
        constraints = [
            models.CheckConstraint(condition=models.Q(end_at__gt=models.F("start_at")), name="appt_end_after_start"),
            models.CheckConstraint(
                condition=models.Q(block_start__lte=models.F("start_at")) & models.Q(block_end__gte=models.F("end_at")),
                name="appt_block_contains_service",
            ),
            ExclusionConstraint(
                name="appt_no_overlap_per_professional",
                expressions=[
                    (TsTzRange("block_start", "block_end", RangeBoundary()), RangeOperators.OVERLAPS),
                    ("professional", RangeOperators.EQUAL),
                ],
                condition=models.Q(status__in=ACTIVE_STATUSES),
            ),
        ]

    def __str__(self):
        return f"{self.code} — {self.start_at:%d/%m %H:%M}"

    @property
    def duration_minutes(self) -> int:
        return int((self.end_at - self.start_at).total_seconds() // 60)

    @property
    def balance_due(self) -> Decimal:
        return max(self.total - self.amount_paid, Decimal("0.00"))


class AppointmentItem(models.Model):
    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="items")
    service = models.ForeignKey("services.Service", null=True, on_delete=models.SET_NULL)
    name = models.CharField(max_length=120)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    duration_minutes = models.PositiveIntegerField()
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position"]


class AppointmentEvent(models.Model):
    """Histórico imutável de alterações do agendamento."""

    class ActorType(models.TextChoices):
        USER = "user", "Usuário"
        CUSTOMER = "customer", "Cliente"
        SYSTEM = "system", "Sistema"

    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="events")
    action = models.CharField(max_length=30)
    from_status = models.CharField(max_length=12, blank=True)
    to_status = models.CharField(max_length=12, blank=True)
    actor = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL)
    actor_type = models.CharField(max_length=10, choices=ActorType.choices, default=ActorType.USER)
    reason = models.CharField(max_length=300, blank=True)
    data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
