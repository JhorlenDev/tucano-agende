from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.customers.models import Customer
from apps.professionals.models import Professional
from apps.services.models import Service
from apps.subscriptions.models import Plan, Subscription
from apps.tenants.models import BookingSettings, BusinessHours, Membership, Role, Tenant

TZ = ZoneInfo("America/Sao_Paulo")
ALL_FEATURES = {k: True for k in (
    "reports", "commissions", "notifications", "custom_branding", "advanced_permissions", "receptionist", "exports"
)}


@dataclass
class TenantCtx:
    tenant: Tenant
    owner: User
    owner_membership: Membership
    professional: Professional
    service: Service
    plan: Plan


def future_weekday(weekday: int = 1, weeks_ahead: int = 1) -> date:
    """Próxima data (no futuro) com o dia da semana pedido (0=segunda)."""
    today = timezone.now().astimezone(TZ).date()
    d = today + timedelta(days=1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d + timedelta(weeks=weeks_ahead - 1)


def at(day: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(day, time(hh, mm), tzinfo=TZ)


@pytest.fixture(autouse=True)
def default_plans(request):
    """Garante os planos padrão (testes transacionais limpam a data migration)."""
    marker = request.node.get_closest_marker("django_db")
    if marker is None:
        return
    request.getfixturevalue("transactional_db" if marker.kwargs.get("transaction") else "db")
    import importlib

    from django.apps import apps as django_apps

    importlib.import_module("apps.subscriptions.migrations.0002_default_plans").create_plans(django_apps, None)


@pytest.fixture
def plan_full(db):
    return Plan.objects.create(
        name="Teste Completo", slug="teste-completo", price_monthly=Decimal("99.00"),
        max_professionals=10, max_users=10, features=ALL_FEATURES,
    )


@pytest.fixture
def plan_basic(db):
    return Plan.objects.get(slug="individual")


def make_tenant(slug: str, plan: Plan, *, email: str | None = None, owner_is_professional=True) -> TenantCtx:
    tenant = Tenant.objects.create(name=slug.replace("-", " ").title(), slug=slug, timezone="America/Sao_Paulo")
    BookingSettings.objects.create(tenant=tenant, slot_interval_minutes=30, min_advance_minutes=0, max_days_ahead=60)
    for wd in range(7):
        BusinessHours.objects.create(tenant=tenant, weekday=wd, start_time=time(9), end_time=time(18))
    owner = User.objects.create_user(email=email or f"owner@{slug}.test", password="Senha@12345", full_name=f"Dono {slug}")
    membership = Membership.objects.create(user=owner, tenant=tenant, role=Role.OWNER)
    Subscription.objects.create(
        tenant=tenant, plan=plan, status=Subscription.Status.ACTIVE,
        current_period_end=timezone.now() + timedelta(days=30),
    )
    prof = Professional.objects.create(
        tenant=tenant, name=f"Profissional {slug}", membership=membership if owner_is_professional else None,
        phone="11999990000",
    )
    service = Service.objects.create(tenant=tenant, name="Corte", price=Decimal("50.00"), duration_minutes=30)
    service.professionals.add(prof)
    return TenantCtx(tenant, owner, membership, prof, service, plan)


@pytest.fixture
def ctx(plan_full) -> TenantCtx:
    return make_tenant("barbearia-a", plan_full)


@pytest.fixture
def other(plan_full) -> TenantCtx:
    return make_tenant("salao-b", plan_full)


@pytest.fixture
def api():
    return APIClient()


def auth(client: APIClient, user: User) -> APIClient:
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def owner_api(ctx, api):
    return auth(api, ctx.owner)


@pytest.fixture
def customer(ctx):
    return Customer.objects.create(tenant=ctx.tenant, name="Maria Cliente", phone="(11) 98888-7777")


def add_member(ctx: TenantCtx, role: str, email: str, *, with_professional=False, permissions=None):
    user = User.objects.create_user(email=email, password="Senha@12345", full_name=email.split("@")[0].title())
    membership = Membership.objects.create(user=user, tenant=ctx.tenant, role=role, permissions=permissions or {})
    prof = None
    if with_professional:
        prof = Professional.objects.create(tenant=ctx.tenant, name=f"Prof {email}", membership=membership)
        ctx.service.professionals.add(prof)
    return user, membership, prof
