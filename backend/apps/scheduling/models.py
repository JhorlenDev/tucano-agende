from django.core.validators import MaxValueValidator
from django.db import models

from apps.core.models import TenantModel


class WorkingHours(TenantModel):
    """Jornada individual do profissional (vários intervalos por dia, ex.: antes/depois do almoço)."""

    professional = models.ForeignKey(
        "professionals.Professional", on_delete=models.CASCADE, related_name="working_hours"
    )
    weekday = models.PositiveSmallIntegerField(validators=[MaxValueValidator(6)])
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        verbose_name = "jornada"
        verbose_name_plural = "jornadas"
        ordering = ["weekday", "start_time"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end_time__gt=models.F("start_time")), name="wh_end_after_start")
        ]


class TimeOff(TenantModel):
    """Folgas, férias e bloqueios. Sem profissional = vale para todo o estabelecimento."""

    class Kind(models.TextChoices):
        DAY_OFF = "day_off", "Folga"
        VACATION = "vacation", "Férias"
        BLOCK = "block", "Bloqueio"
        BREAK = "break", "Intervalo"

    professional = models.ForeignKey(
        "professionals.Professional", null=True, blank=True, on_delete=models.CASCADE, related_name="time_offs"
    )
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.BLOCK)
    start_at = models.DateTimeField()
    end_at = models.DateTimeField()
    reason = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        verbose_name = "bloqueio/folga"
        verbose_name_plural = "bloqueios/folgas"
        ordering = ["start_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end_at__gt=models.F("start_at")), name="timeoff_end_after_start")
        ]


class Holiday(TenantModel):
    date = models.DateField()
    name = models.CharField(max_length=100)
    closed = models.BooleanField("fechado o dia inteiro", default=True)

    class Meta:
        verbose_name = "feriado"
        ordering = ["date"]
        constraints = [models.UniqueConstraint(fields=["tenant", "date"], name="uniq_holiday_per_tenant_date")]
