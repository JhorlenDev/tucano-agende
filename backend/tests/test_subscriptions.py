from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.subscriptions.models import Subscription, SubscriptionInvoice
from apps.subscriptions.services import register_invoice_payment
from apps.subscriptions.tasks import refresh_subscription_statuses

from .conftest import at, auth, future_weekday, make_tenant

pytestmark = pytest.mark.django_db


def test_status_computation_with_grace(ctx):
    sub = ctx.tenant.subscription
    now = timezone.now()
    sub.current_period_end = now - timedelta(days=2)
    sub.grace_days = 5
    assert sub.compute_status(now) == "past_due"
    sub.current_period_end = now - timedelta(days=6)
    assert sub.compute_status(now) == "suspended"


def test_suspended_tenant_is_read_only_and_data_kept(owner_api, ctx):
    sub = ctx.tenant.subscription
    sub.status = Subscription.Status.SUSPENDED
    sub.save()
    assert owner_api.get("/api/v1/services/").status_code == 200
    r = owner_api.post("/api/v1/services/", {"name": "Novo", "price": "10", "duration_minutes": 30}, format="json")
    assert r.status_code == 402
    assert r.json()["error"]["code"] == "subscription_inactive"
    assert ctx.tenant.__class__.objects.filter(pk=ctx.tenant.pk).exists()
    # a tela de assinatura continua acessível
    assert owner_api.get("/api/v1/subscriptions/current/").status_code == 200


def test_suspended_tenant_blocks_public_booking(ctx):
    sub = ctx.tenant.subscription
    sub.status = Subscription.Status.SUSPENDED
    sub.save()
    c = APIClient()
    assert c.get(f"/api/v1/public/{ctx.tenant.slug}/").json()["accepting_bookings"] is False
    r = c.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", {
        "service_ids": [str(ctx.service.pk)], "start_at": at(future_weekday(1), 10).isoformat(),
        "name": "Fulano", "phone": "11999998888", "accept_privacy": True}, format="json")
    assert r.status_code == 402


def test_periodic_task_moves_overdue_to_suspended(ctx):
    sub = ctx.tenant.subscription
    sub.current_period_end = timezone.now() - timedelta(days=30)
    sub.save()
    refresh_subscription_statuses()
    sub.refresh_from_db()
    assert sub.status == "suspended" and sub.suspended_at


def test_invoice_payment_renews_and_reactivates(ctx):
    sub = ctx.tenant.subscription
    sub.status = Subscription.Status.SUSPENDED
    sub.current_period_end = timezone.now() - timedelta(days=20)
    sub.save()
    inv = SubscriptionInvoice.objects.create(subscription=sub, reference_month=timezone.now().date().replace(day=1),
                                             amount=Decimal("79.90"), due_date=timezone.now().date())
    register_invoice_payment(inv)
    sub.refresh_from_db()
    assert sub.status == "active"
    assert sub.current_period_end > timezone.now() + timedelta(days=27)


def test_professional_limit_by_plan(api, plan_basic):
    t = make_tenant("manicure-solo", plan_basic)
    auth(api, t.owner)
    r = api.post("/api/v1/professionals/", {"name": "Segunda"}, format="json")
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "plan_limit"


def test_features_gated_by_plan(api, plan_basic):
    t = make_tenant("manicure-solo", plan_basic)
    auth(api, t.owner)
    assert api.get("/api/v1/reports/appointments/").status_code == 403
    r = api.patch(f"/api/v1/professionals/{t.professional.pk}/", {"commission_type": "percent", "commission_value": "10"}, format="json")
    assert r.status_code == 403
    r = api.post("/api/v1/team/", {"full_name": "R", "email": "r@x.test", "role": "receptionist"}, format="json")
    assert r.status_code == 403


def test_trial_started_on_onboarding_and_expires(api):
    from apps.accounts.models import User

    user = User.objects.create_user(email="novo@x.test", password="Senha@12345", full_name="Novo Dono")
    auth(api, user)
    r = api.post("/api/v1/tenants/onboarding/", {
        "name": "Studio Teste", "segment": "nails", "operation_mode": "solo",
        "services": [{"name": "Manicure", "price": "35.00", "duration_minutes": 45}],
        "business_hours": [{"weekday": 1, "start_time": "09:00", "end_time": "18:00"}],
    }, format="json")
    assert r.status_code == 201, r.content
    sub = Subscription.objects.get(tenant__slug=r.json()["slug"])
    assert sub.status == "trialing" and sub.plan.slug == "individual"
    assert sub.compute_status(sub.trial_ends_at + timedelta(days=sub.grace_days + 1)) == "suspended"
