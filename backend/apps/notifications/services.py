"""Orquestração de notificações: idempotência, renderização e enfileiramento."""

import logging

from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import Notification, NotificationEvent, NotificationSettings

logger = logging.getLogger("tucano.notifications")


def get_settings(tenant) -> NotificationSettings:
    obj, _ = NotificationSettings.objects.get_or_create(
        tenant=tenant, defaults={"reminder_offsets_minutes": [1440, 120]}
    )
    return obj


def queue_notification(*, tenant, event, recipient, message, idempotency_key, appointment=None, channel="whatsapp"):
    """Cria a notificação uma única vez por idempotency_key e agenda o envio."""
    if not recipient:
        return None
    try:
        with transaction.atomic():
            notification = Notification.objects.create(
                tenant=tenant,
                appointment=appointment,
                event=event,
                channel=channel,
                recipient=recipient,
                message=message,
                idempotency_key=idempotency_key[:160],
            )
    except IntegrityError:
        return None  # já existe: evita duplicidade

    from .tasks import send_notification

    transaction.on_commit(lambda: send_notification.delay(str(notification.pk)))
    return notification


def _fmt(appt):
    from apps.scheduling.engine import tenant_tz

    local = appt.start_at.astimezone(tenant_tz(appt.tenant))
    return local.strftime("%d/%m/%Y"), local.strftime("%H:%M")


def render(appt, event: str) -> str:
    day, hour = _fmt(appt)
    services = ", ".join(appt.items.values_list("name", flat=True))
    t = appt.tenant.name
    prof = appt.professional.public_name
    if event == NotificationEvent.APPOINTMENT_CONFIRMED:
        return f"{t}: seu agendamento está confirmado para {day} às {hour} ({services}) com {prof}. Código {appt.code}."
    if event == NotificationEvent.APPOINTMENT_REMINDER:
        return f"Lembrete {t}: você tem horário em {day} às {hour} ({services}) com {prof}. Código {appt.code}."
    if event == NotificationEvent.APPOINTMENT_CANCELLED:
        return f"{t}: o agendamento {appt.code} de {day} às {hour} foi cancelado."
    if event == NotificationEvent.APPOINTMENT_RESCHEDULED:
        return f"{t}: seu agendamento {appt.code} foi remarcado para {day} às {hour} com {prof}."
    if event == NotificationEvent.PROFESSIONAL_NEW_BOOKING:
        return f"Novo agendamento: {appt.customer.name} — {services} em {day} às {hour}. Código {appt.code}."
    return f"{t}: atualização do agendamento {appt.code}."


def dispatch_appointment_event(appointment_id, action: str):
    """Chamado após commit das operações de agendamento."""
    from apps.appointments.models import Appointment, AppointmentStatus
    from apps.subscriptions.services import has_feature

    appt = Appointment.objects.select_related("tenant", "customer", "professional").filter(pk=appointment_id).first()
    if appt is None or not has_feature(appt.tenant, "notifications"):
        return
    cfg = get_settings(appt.tenant)
    if not cfg.enabled:
        return

    stamp = appt.updated_at.strftime("%Y%m%d%H%M%S%f")
    customer_phone = appt.customer.phone
    jobs = []
    if action in ("created", "confirmed") and appt.status == AppointmentStatus.CONFIRMED and cfg.send_confirmation:
        jobs.append((NotificationEvent.APPOINTMENT_CONFIRMED, customer_phone, f"confirmed:{appt.pk}"))
    if action == "created" and cfg.notify_professional_new_booking and appt.professional.phone:
        jobs.append((NotificationEvent.PROFESSIONAL_NEW_BOOKING, appt.professional.phone, f"prof_new:{appt.pk}"))
    if action == "cancelled" and cfg.send_cancellation:
        jobs.append((NotificationEvent.APPOINTMENT_CANCELLED, customer_phone, f"cancelled:{appt.pk}"))
    if action == "rescheduled" and cfg.send_reschedule:
        jobs.append((NotificationEvent.APPOINTMENT_RESCHEDULED, customer_phone, f"rescheduled:{appt.pk}:{stamp}"))

    for event, recipient, key in jobs:
        queue_notification(
            tenant=appt.tenant,
            appointment=appt,
            event=event,
            recipient=recipient,
            message=render(appt, event),
            idempotency_key=key,
        )


def deliver(notification: Notification) -> Notification:
    """Envia uma notificação via provedor configurado, registrando tentativas e erros."""
    from .providers import ProviderError, get_provider

    if notification.status in (Notification.Status.SENT, Notification.Status.SKIPPED):
        return notification
    if notification.appointment_id and notification.event == NotificationEvent.APPOINTMENT_REMINDER:
        from apps.appointments.models import AppointmentStatus

        if notification.appointment.status not in (AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING):
            notification.status = Notification.Status.SKIPPED
            notification.last_error = "Agendamento não está mais ativo."
            notification.save(update_fields=["status", "last_error", "updated_at"])
            return notification

    provider = get_provider()
    notification.attempts += 1
    notification.provider = provider.name
    try:
        result = provider.send(channel=notification.channel, recipient=notification.recipient, message=notification.message)
    except ProviderError as exc:
        notification.last_error = str(exc)[:1000]
        if not exc.retryable or notification.attempts >= notification.max_attempts:
            notification.status = Notification.Status.FAILED
        notification.save()
        if exc.retryable and notification.attempts < notification.max_attempts:
            raise
        return notification
    notification.status = Notification.Status.SENT
    notification.sent_at = timezone.now()
    notification.provider_message_id = result.provider_message_id
    notification.last_error = ""
    notification.save()
    return notification
