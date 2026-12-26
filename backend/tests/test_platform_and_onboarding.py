import pytest

from apps.accounts.models import User
from apps.audit.models import AuditLog
from apps.professionals.models import Professional
from apps.services.models import Service

from .conftest import auth

pytestmark = pytest.mark.django_db


@pytest.fixture
def admin_api(api):
    admin = User.objects.create_user(email="admin@tucanodev.test", password="Senha@12345", full_name="Admin", is_platform_admin=True)
    return auth(api, admin)


def test_platform_requires_superadmin(owner_api):
    assert owner_api.get("/api/v1/platform/dashboard/").status_code == 403
    assert owner_api.get("/api/v1/platform/tenants/").status_code == 403


def test_platform_dashboard_and_tenant_list(admin_api, ctx, other):
    d = admin_api.get("/api/v1/platform/dashboard/").json()
    assert d["tenants_total"] == 2 and d["active"] == 2
    assert d["mrr"] == "198.00"
    rows = admin_api.get("/api/v1/platform/tenants/").json()["results"]
    assert {r["slug"] for r in rows} == {ctx.tenant.slug, other.tenant.slug}


def test_platform_suspend_and_reactivate_is_audited(admin_api, ctx):
    sid = ctx.tenant.subscription.pk
    r = admin_api.post(f"/api/v1/platform/subscriptions/{sid}/suspend/", {"reason": "Inadimplência"}, format="json")
    assert r.json()["status"] == "suspended"
    r = admin_api.post(f"/api/v1/platform/subscriptions/{sid}/reactivate/", {}, format="json")
    assert r.json()["status"] == "active"
    actions = set(AuditLog.objects.filter(tenant=ctx.tenant).values_list("action", flat=True))
    assert {"platform.subscription_suspended", "platform.subscription_reactivated"} <= actions


def test_support_access_requires_justification_and_is_audited(admin_api, ctx):
    url = f"/api/v1/platform/tenants/{ctx.tenant.pk}/operational/"
    assert admin_api.get(url).status_code == 400
    r = admin_api.get(url, {"justification": "Chamado #123 - erro na agenda"})
    assert r.status_code == 200
    log = AuditLog.objects.get(action="platform.support_access")
    assert log.justification.startswith("Chamado #123")


def test_platform_plan_price_editable(admin_api):
    from apps.subscriptions.models import Plan

    plan = Plan.objects.get(slug="profissional")
    r = admin_api.patch(f"/api/v1/platform/plans/{plan.pk}/", {"price_monthly": "89.90"}, format="json")
    assert r.status_code == 200 and r.json()["price_monthly"] == "89.90"


def test_platform_invoice_flow(admin_api, ctx):
    sid = str(ctx.tenant.subscription.pk)
    r = admin_api.post("/api/v1/platform/invoices/", {"subscription": sid, "reference_month": "2026-12-15",
                                                      "amount": "99.00", "due_date": "2026-12-20"}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["reference_month"] == "2026-12-01"
    dup = admin_api.post("/api/v1/platform/invoices/", {"subscription": sid, "reference_month": "2026-12-01",
                                                        "amount": "99.00", "due_date": "2026-12-20"}, format="json")
    assert dup.status_code in (400, 409)
    r = admin_api.post(f"/api/v1/platform/invoices/{r.json()['id']}/pay/", {"payment_method": "pix"}, format="json")
    assert r.json()["status"] == "paid"


def test_onboarding_team_mode_and_slug(api):
    user = User.objects.create_user(email="ana@salao.test", password="Senha@12345", full_name="Ana Dona")
    auth(api, user)
    assert api.get("/api/v1/tenants/slug-availability/", {"slug": "admin"}).json()["available"] is False
    r = api.post("/api/v1/tenants/onboarding/", {
        "name": "Salão da Ana", "slug": "salao-ana", "segment": "salon", "operation_mode": "team",
        "owner_is_professional": False, "whatsapp": "11999990000",
        "services": [{"name": "Escova", "price": "60", "duration_minutes": 45, "category": "Cabelo"},
                     {"name": "Corte feminino", "price": "80", "duration_minutes": 60, "category": "Cabelo"}],
        "business_hours": [{"weekday": d, "start_time": "09:00", "end_time": "19:00"} for d in range(6)],
    }, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["public_url"].endswith("/agendar/salao-ana")
    assert Professional.objects.filter(tenant__slug="salao-ana").count() == 0
    assert Service.objects.filter(tenant__slug="salao-ana").count() == 2
    me = api.get("/api/v1/auth/me/").json()
    assert me["active"]["tenant"]["slug"] == "salao-ana"


def test_onboarding_solo_creates_professional(api):
    user = User.objects.create_user(email="bia@nails.test", password="Senha@12345", full_name="Bia Nails")
    auth(api, user)
    r = api.post("/api/v1/tenants/onboarding/", {
        "name": "Bia Nails", "segment": "nails", "operation_mode": "solo",
        "services": [{"name": "Manicure", "price": "35", "duration_minutes": 40}],
        "business_hours": [{"weekday": 1, "start_time": "09:00", "end_time": "12:00"},
                           {"weekday": 1, "start_time": "11:00", "end_time": "18:00"}],
    }, format="json")
    assert r.status_code == 400  # intervalos sobrepostos
    r = api.post("/api/v1/tenants/onboarding/", {
        "name": "Bia Nails", "segment": "nails", "operation_mode": "solo",
        "services": [{"name": "Manicure", "price": "35", "duration_minutes": 40}],
        "business_hours": [{"weekday": 1, "start_time": "09:00", "end_time": "18:00"}],
    }, format="json")
    assert r.status_code == 201
    prof = Professional.objects.get(tenant__slug=r.json()["slug"])
    assert prof.membership.user == user
    assert list(prof.services.values_list("name", flat=True)) == ["Manicure"]


def test_duplicate_service_name_rejected_case_insensitive(owner_api):
    r = owner_api.post("/api/v1/services/", {"name": "CORTE", "price": "10", "duration_minutes": 30}, format="json")
    assert r.status_code == 400


def test_service_crud_and_search(owner_api, ctx):
    r = owner_api.post("/api/v1/services/", {"name": "Barba", "price": "35.50", "duration_minutes": 20,
                                             "professional_ids": [str(ctx.professional.pk)]}, format="json")
    assert r.status_code == 201 and r.json()["price"] == "35.50"
    sid = r.json()["id"]
    assert owner_api.patch(f"/api/v1/services/{sid}/", {"is_active": False}, format="json").json()["is_active"] is False
    assert owner_api.get("/api/v1/services/", {"search": "barb"}).json()["count"] == 1


def test_professional_crud(owner_api, ctx):
    r = owner_api.post("/api/v1/professionals/", {"name": "Lucas Silva", "commission_type": "percent",
                                                  "commission_value": "30", "service_ids": [str(ctx.service.pk)]}, format="json")
    assert r.status_code == 201, r.content
    assert owner_api.post("/api/v1/professionals/", {"name": "x", "commission_type": "percent", "commission_value": "130"},
                          format="json").status_code == 400


def test_customer_duplicate_phone_and_anonymize(owner_api, ctx, customer):
    r = owner_api.post("/api/v1/customers/", {"name": "Outra Maria", "phone": "+55 11 98888-7777"}, format="json")
    assert r.status_code == 400
    r = owner_api.post(f"/api/v1/customers/{customer.pk}/anonymize/", {}, format="json")
    assert r.status_code == 200 and r.json()["name"] == "Cliente anonimizado"


def test_data_export(owner_api, ctx):
    r = owner_api.get("/api/v1/tenants/current/export/")
    assert r.status_code == 200 and b'"customers"' in r.content


def test_health(api):
    r = api.get("/api/v1/health/")
    assert r.status_code == 200 and r.json()["database"] == "ok"


def test_swagger_schema(api):
    assert api.get("/api/schema/").status_code == 200
