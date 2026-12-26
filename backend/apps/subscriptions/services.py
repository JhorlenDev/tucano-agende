from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.core.exceptions import BusinessRuleError

from .models import Plan, Subscription

WRITE_ALLOWED = {Subscription.Status.TRIALING, Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE}


def get_subscription(tenant) -> Subscription | None:
    try:
        return tenant.subscription
    except Subscription.DoesNotExist:
        return None


def effective_status(tenant) -> str | None:
    sub = get_subscription(tenant)
    return sub.compute_status() if sub else None


def tenant_can_write(tenant) -> bool:
    return effective_status(tenant) in WRITE_ALLOWED


def tenant_accepts_bookings(tenant) -> bool:
    return tenant.is_active and tenant.public_page_enabled and tenant_can_write(tenant)


def has_feature(tenant, key: str) -> bool:
    sub = get_subscription(tenant)
    return bool(sub and sub.plan.has_feature(key))


def require_feature(tenant, key: str, label: str = "") -> None:
    if not has_feature(tenant, key):
        raise BusinessRuleError(
            f"Recurso não incluído no seu plano{': ' + label if label else ''}. Faça upgrade para utilizar.",
            code="plan_feature",
            status_code=403,
        )


def check_professional_limit(tenant) -> None:
    from apps.professionals.models import Professional

    sub = get_subscription(tenant)
    if not sub:
        raise BusinessRuleError("Estabelecimento sem assinatura.", code="plan_limit", status_code=403)
    limit = sub.plan.max_professionals
    if limit and Professional.objects.filter(tenant=tenant, is_active=True).count() >= limit:
        raise BusinessRuleError(
            f"Seu plano permite até {limit} profissional(is) ativo(s). Faça upgrade para adicionar mais.",
            code="plan_limit",
            status_code=403,
        )


def check_user_limit(tenant) -> None:
    from apps.tenants.models import Membership

    sub = get_subscription(tenant)
    limit = sub.plan.max_users if sub else 1
    if limit and Membership.objects.filter(tenant=tenant, is_active=True).count() >= limit:
        raise BusinessRuleError(
            f"Seu plano permite até {limit} usuário(s). Faça upgrade para adicionar mais.",
            code="plan_limit",
            status_code=403,
        )


def default_plan() -> Plan:
    plan = Plan.objects.filter(is_active=True, is_default=True).first() or Plan.objects.filter(is_active=True).first()
    if plan is None:
        raise BusinessRuleError("Nenhum plano disponível. Contate o suporte.")
    return plan


def start_trial(tenant, plan: Plan | None = None) -> Subscription:
    plan = plan or default_plan()
    now = timezone.now()
    return Subscription.objects.create(
        tenant=tenant,
        plan=plan,
        status=Subscription.Status.TRIALING,
        trial_ends_at=now + timedelta(days=plan.trial_days),
    )


def refresh_status(sub: Subscription, *, save: bool = True) -> Subscription:
    new = sub.compute_status()
    if new != sub.status:
        sub.status = new
        if new == Subscription.Status.SUSPENDED and not sub.suspended_at:
            sub.suspended_at = timezone.now()
        if save:
            sub.save(update_fields=["status", "suspended_at", "updated_at"])
    return sub


def _add_month(dt):
    month = dt.month + 1
    year = dt.year + (month - 1) // 12
    month = (month - 1) % 12 + 1
    import calendar

    day = min(dt.day, calendar.monthrange(year, month)[1])
    return dt.replace(year=year, month=month, day=day)


@transaction.atomic
def register_invoice_payment(invoice, *, actor=None, method: str = "", notes: str = ""):
    """Baixa manual de mensalidade: renova o período e reativa a assinatura."""
    from .models import SubscriptionInvoice

    invoice = SubscriptionInvoice.objects.select_for_update().select_related("subscription").get(pk=invoice.pk)
    if invoice.status == SubscriptionInvoice.Status.PAID:
        raise BusinessRuleError("Mensalidade já paga.", status_code=409)
    invoice.status = SubscriptionInvoice.Status.PAID
    invoice.paid_at = timezone.now()
    invoice.payment_method = method[:30]
    invoice.notes = notes[:300] or invoice.notes
    invoice.registered_by = actor
    invoice.save()
    renew(invoice.subscription)
    return invoice


def renew(sub: Subscription) -> Subscription:
    now = timezone.now()
    base = sub.current_period_end if sub.current_period_end and sub.current_period_end > now else now
    if sub.status == Subscription.Status.TRIALING and sub.trial_ends_at and sub.trial_ends_at > now:
        base = sub.trial_ends_at
    sub.current_period_end = _add_month(base)
    sub.status = Subscription.Status.ACTIVE
    sub.suspended_at = None
    sub.cancelled_at = None
    sub.save()
    return sub
