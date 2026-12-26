from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from .models import Notification, NotificationEvent
from .providers import ProviderError


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_notification(self, notification_id: str):
    from .services import deliver

    notification = Notification.objects.select_related("appointment").filter(pk=notification_id).first()
    if notification is None:
        return "missing"
    try:
        deliver(notification)
    except ProviderError as exc:
        raise self.retry(exc=exc, countdown=60 * (2 ** self.request.retries))
    return notification.status


@shared_task
def schedule_reminders() -> int:
    """Cria lembretes para agendamentos cujos horários entram nas janelas configuradas."""
    from apps.appointments.models import Appointment, AppointmentStatus
    from apps.subscriptions.services import has_feature

    from .services import get_settings, queue_notification, render

    now = timezone.now()
    created = 0
    qs = Appointment.objects.filter(
        status__in=[AppointmentStatus.CONFIRMED],
        start_at__gt=now,
        start_at__lte=now + timedelta(days=2),
    ).select_related("tenant", "customer", "professional")
    for appt in qs:
        if not has_feature(appt.tenant, "notifications"):
            continue
        cfg = get_settings(appt.tenant)
        if not cfg.enabled:
            continue
        for offset in cfg.reminder_offsets_minutes or []:
            send_at = appt.start_at - timedelta(minutes=int(offset))
            # janela: a partir do momento do lembrete, sem disparar lembretes atrasados demais
            if send_at <= now < send_at + timedelta(minutes=30):
                n = queue_notification(
                    tenant=appt.tenant,
                    appointment=appt,
                    event=NotificationEvent.APPOINTMENT_REMINDER,
                    recipient=appt.customer.phone,
                    message=render(appt, NotificationEvent.APPOINTMENT_REMINDER),
                    idempotency_key=f"reminder:{appt.pk}:{offset}:{appt.start_at.isoformat()}",
                )
                created += n is not None
    return created


@shared_task
def retry_failed_notifications() -> int:
    """Reenfileira notificações presas em 'queued' (ex.: worker caiu)."""
    stale = Notification.objects.filter(
        status=Notification.Status.QUEUED,
        created_at__lt=timezone.now() - timedelta(minutes=10),
        attempts__lt=4,
    )[:200]
    for n in stale:
        send_notification.delay(str(n.pk))
    return len(stale)
