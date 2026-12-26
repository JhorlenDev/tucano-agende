from django.db import models

from apps.core.models import TimeStampedModel


class NotificationEvent(models.TextChoices):
    APPOINTMENT_CONFIRMED = "appointment_confirmed", "Agendamento confirmado"
    APPOINTMENT_REMINDER = "appointment_reminder", "Lembrete de atendimento"
    APPOINTMENT_CANCELLED = "appointment_cancelled", "Agendamento cancelado"
    APPOINTMENT_RESCHEDULED = "appointment_rescheduled", "Agendamento remarcado"
    PROFESSIONAL_NEW_BOOKING = "professional_new_booking", "Novo agendamento (profissional)"
    SUBSCRIPTION_EXPIRING = "subscription_expiring", "Assinatura próxima do vencimento"


class NotificationSettings(TimeStampedModel):
    tenant = models.OneToOneField("tenants.Tenant", on_delete=models.CASCADE, related_name="notification_settings")
    enabled = models.BooleanField(default=True)
    reminder_offsets_minutes = models.JSONField(default=list, blank=True, help_text="Ex.: [1440, 120]")
    notify_professional_new_booking = models.BooleanField(default=True)
    send_confirmation = models.BooleanField(default=True)
    send_cancellation = models.BooleanField(default=True)
    send_reschedule = models.BooleanField(default=True)


class Notification(TimeStampedModel):
    class Status(models.TextChoices):
        QUEUED = "queued", "Na fila"
        SENT = "sent", "Enviada"
        FAILED = "failed", "Falhou"
        SKIPPED = "skipped", "Ignorada"

    class Channel(models.TextChoices):
        WHATSAPP = "whatsapp", "WhatsApp"
        EMAIL = "email", "E-mail"

    tenant = models.ForeignKey("tenants.Tenant", null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    appointment = models.ForeignKey(
        "appointments.Appointment", null=True, blank=True, on_delete=models.CASCADE, related_name="notifications"
    )
    event = models.CharField(max_length=40, choices=NotificationEvent.choices)
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.WHATSAPP)
    recipient = models.CharField(max_length=120)
    message = models.TextField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.QUEUED)
    provider = models.CharField(max_length=30, blank=True)
    provider_message_id = models.CharField(max_length=120, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=4)
    last_error = models.TextField(blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    idempotency_key = models.CharField(max_length=160, unique=True)

    class Meta:
        verbose_name = "notificação"
        verbose_name_plural = "notificações"
        ordering = ["-created_at"]
