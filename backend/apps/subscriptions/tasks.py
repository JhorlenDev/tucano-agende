from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from .models import Subscription
from .services import refresh_status


@shared_task
def refresh_subscription_statuses() -> int:
    changed = 0
    for sub in Subscription.objects.exclude(status__in=[Subscription.Status.CANCELLED]).select_related("plan"):
        before = sub.status
        refresh_status(sub)
        changed += before != sub.status
    return changed


@shared_task
def notify_expiring_subscriptions() -> int:
    from apps.notifications.services import queue_notification

    now = timezone.now()
    limit = now + timedelta(days=settings.SUBSCRIPTION_EXPIRING_NOTICE_DAYS)
    count = 0
    for sub in Subscription.objects.filter(
        status__in=[Subscription.Status.TRIALING, Subscription.Status.ACTIVE]
    ).select_related("tenant", "plan"):
        due = sub.due_at
        if not due or not (now < due <= limit):
            continue
        owner = sub.tenant.memberships.filter(role="owner", is_active=True).select_related("user").first()
        recipient = (sub.tenant.whatsapp or (owner.user.phone if owner else "")).strip()
        if not recipient:
            continue
        msg = (
            f"Tucano Agende: a assinatura de {sub.tenant.name} vence em {due.astimezone().strftime('%d/%m/%Y')}. "
            "Regularize para continuar recebendo agendamentos."
        )
        queue_notification(
            tenant=sub.tenant,
            event="subscription_expiring",
            recipient=recipient,
            message=msg,
            idempotency_key=f"sub_expiring:{sub.pk}:{due.date().isoformat()}",
        )
        count += 1
    return count
