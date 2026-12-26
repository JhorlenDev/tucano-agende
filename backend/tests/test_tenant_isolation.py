"""Prova que um estabelecimento não lê nem altera dados de outro."""

from decimal import Decimal

import pytest

from apps.appointments import services as appt_services
from apps.customers.models import Customer
from apps.finance.models import Expense
from apps.scheduling.models import TimeOff

from .conftest import at, auth, future_weekday

pytestmark = pytest.mark.django_db


@pytest.fixture
def other_data(other):
    customer = Customer.objects.create(tenant=other.tenant, name="Cliente B", phone="11977776666")
    appt, _ = appt_services.create_appointment(
        tenant=other.tenant, customer=customer, services=[other.service], start_at=at(future_weekday(2), 10),
        professional=other.professional,
    )
    expense = Expense.objects.create(tenant=other.tenant, description="Aluguel B", amount=Decimal("1000"), date=appt.start_at.date())
    timeoff = TimeOff.objects.create(tenant=other.tenant, professional=other.professional,
                                     start_at=at(future_weekday(3), 9), end_at=at(future_weekday(3), 10))
    return {"customer": customer, "appointment": appt, "expense": expense, "timeoff": timeoff}


def test_lists_only_show_own_tenant(owner_api, ctx, other, other_data):
    for url in ["/api/v1/services/", "/api/v1/professionals/", "/api/v1/customers/", "/api/v1/appointments/",
                "/api/v1/finance/expenses/", "/api/v1/availability/time-offs/"]:
        r = owner_api.get(url)
        assert r.status_code == 200, url
        ids = {row["id"] for row in r.json()["results"]}
        foreign = {str(other.service.pk), str(other.professional.pk), str(other_data["customer"].pk),
                   str(other_data["appointment"].pk), str(other_data["expense"].pk), str(other_data["timeoff"].pk)}
        assert not ids & foreign, url


@pytest.mark.parametrize("path,key", [
    ("services", "service"), ("professionals", "professional"), ("customers", "customer"),
    ("appointments", "appointment"), ("finance/expenses", "expense"), ("availability/time-offs", "timeoff"),
])
def test_cannot_read_or_modify_foreign_objects(owner_api, other, other_data, path, key):
    obj = {"service": other.service, "professional": other.professional}.get(key) or other_data[key]
    url = f"/api/v1/{path}/{obj.pk}/"
    assert owner_api.get(url).status_code == 404
    if path != "appointments":
        assert owner_api.patch(url, {"name": "hack", "description": "hack"}, format="json").status_code == 404
        assert owner_api.delete(url).status_code == 404


def test_cannot_operate_foreign_appointment(owner_api, other_data):
    appt = other_data["appointment"]
    for action in ["check-in", "start", "cancel", "no-show"]:
        assert owner_api.post(f"/api/v1/appointments/{appt.pk}/{action}/", {}, format="json").status_code == 404
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/payments/", {"payments": [{"method": "pix", "amount": "10"}]}, format="json")
    assert r.status_code == 404
    appt.refresh_from_db()
    assert appt.status == "confirmed"


def test_cannot_reference_foreign_ids_on_create(owner_api, ctx, other, other_data):
    r = owner_api.post("/api/v1/services/", {"name": "Novo", "price": "10.00", "duration_minutes": 30,
                                             "professional_ids": [str(other.professional.pk)]}, format="json")
    assert r.status_code == 400
    r = owner_api.post("/api/v1/appointments/", {
        "customer_id": str(other_data["customer"].pk), "service_ids": [str(ctx.service.pk)],
        "start_at": at(future_weekday(2), 11).isoformat(),
    }, format="json")
    assert r.status_code == 400


def test_tenant_header_cannot_select_foreign_tenant(owner_api, other):
    r = owner_api.get("/api/v1/services/", HTTP_X_TENANT=other.tenant.slug)
    assert r.status_code == 403


def test_tenant_field_in_payload_is_ignored(owner_api, ctx, other):
    r = owner_api.post("/api/v1/customers/", {"name": "Fulano", "phone": "11955554444", "tenant": str(other.tenant.pk)}, format="json")
    assert r.status_code == 201
    assert Customer.objects.get(pk=r.json()["id"]).tenant_id == ctx.tenant.pk


def test_reports_and_dashboard_are_isolated(owner_api, other_data):
    r = owner_api.get("/api/v1/reports/appointments/", {"date_from": "2020-01-01", "date_to": "2020-12-31"})
    assert r.status_code == 200
    d = owner_api.get("/api/v1/reports/dashboard/", {"date": other_data["appointment"].start_at.date().isoformat()}).json()
    assert d["counts"]["total"] == 0


def test_user_without_membership_gets_403(api, other):
    from apps.accounts.models import User

    u = User.objects.create_user(email="solto@x.com", password="Senha@12345", full_name="Solto")
    auth(api, u)
    assert api.get("/api/v1/services/").status_code == 403
