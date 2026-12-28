"""Sinal via Pix no agendamento online (conferido pelo estabelecimento)."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from freezegun import freeze_time
from rest_framework.test import APIClient

from apps.appointments import services
from apps.appointments.models import Appointment
from apps.core.pix import brcode, crc16, validate_key
from apps.finance.models import Payment
from apps.tenants.models import BookingSettings

from .conftest import at, future_weekday

pytestmark = pytest.mark.django_db
D = Appointment.DepositStatus


@pytest.fixture
def pub():
    return APIClient()


@pytest.fixture
def deposit_on(ctx):
    BookingSettings.objects.filter(tenant=ctx.tenant).update(
        deposit_enabled=True, deposit_percent=30, deposit_hold_minutes=15,
        pix_key_type="email", pix_key="pix@barbearia.test", pix_holder_name="Barbearia A", pix_city="São Paulo",
    )
    return ctx


def book(pub, ctx, hh=10):
    payload = {"service_ids": [str(ctx.service.pk)], "start_at": at(future_weekday(1), hh).isoformat(),
               "name": "Paula Lima", "phone": "(11) 97777-6666", "accept_privacy": True}
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", payload, format="json")
    assert r.status_code == 201, r.content
    return r.json()


def test_pix_brcode_is_well_formed():
    assert crc16("123456789") == "29B1"
    code = brcode(key="pix@loja.test", kind="email", name="Salão Ç", city="São Paulo", amount=Decimal("15.00"), txid="AB-12")
    assert code.startswith("000201") and "br.gov.bcb.pix" in code and "540515.00" in code
    assert "SALAO C" in code and "0504AB12" in code
    assert code[-4:] == crc16(code[:-4])


@pytest.mark.parametrize(("key", "kind", "ok"), [
    ("529.982.247-25", "cpf", True), ("111.111.111-11", "cpf", False),
    ("11.222.333/0001-81", "cnpj", True), ("(11) 98765-4321", "phone", True), ("123", "phone", False),
    ("a@b.co", "email", True), ("123e4567-e89b-12d3-a456-426614174000", "random", True),
])
def test_pix_key_validation(key, kind, ok):
    assert (validate_key(key, kind) is None) is ok


def test_settings_require_valid_pix_data(owner_api, ctx):
    r = owner_api.patch("/api/v1/tenants/current/booking-settings/", {"deposit_enabled": True}, format="json")
    assert r.status_code == 400
    body = r.json()["error"]["details"]
    assert "pix_key_type" in body and "pix_holder_name" in body
    r = owner_api.patch("/api/v1/tenants/current/booking-settings/", {
        "deposit_enabled": True, "pix_key_type": "cpf", "pix_key": "529.982.247-25",
        "pix_holder_name": "Dono", "pix_city": "Manaus"}, format="json")
    assert r.status_code == 200, r.content


def test_without_deposit_booking_is_confirmed(pub, ctx):
    body = book(pub, ctx)
    assert body["status"] == "confirmed" and body["deposit"] is None


def test_online_booking_holds_slot_until_deposit(pub, deposit_on):
    ctx = deposit_on
    info = pub.get(f"/api/v1/public/{ctx.tenant.slug}/").json()
    assert info["booking"]["deposit"] == {"percent": 30, "hold_minutes": 15}
    body = book(pub, ctx)
    assert body["status"] == "pending"
    dep = body["deposit"]
    assert dep["amount"] == "15.00" and dep["status"] == "awaiting" and dep["balance"] == "35.00"
    assert dep["pix"]["code"].startswith("000201") and "540515.00" in dep["pix"]["code"]
    # o horário fica reservado: ninguém mais consegue pegar
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/",
                 {"service_ids": [str(ctx.service.pk)], "start_at": at(future_weekday(1), 10).isoformat(),
                  "name": "Outra", "phone": "(11) 95555-4444", "accept_privacy": True}, format="json")
    assert r.status_code == 409


def test_customer_reports_and_owner_confirms(pub, owner_api, deposit_on):
    ctx = deposit_on
    body = book(pub, ctx)
    url = f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/deposit/report/"
    assert pub.post(url, {"token": "errado"}, format="json").status_code == 404
    r = pub.post(url, {"token": body["token"]}, format="json")
    assert r.status_code == 200 and r.json()["deposit"]["status"] == "reported"

    appt = Appointment.objects.get(code=body["code"])
    listed = owner_api.get("/api/v1/appointments/", {"deposit_status": "awaiting,reported"}).json()["results"]
    assert [a["code"] for a in listed] == [appt.code] and "confirm_deposit" in listed[0]["allowed_actions"]

    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/confirm-deposit/")
    assert r.status_code == 200, r.content
    data = r.json()
    assert data["status"] == "confirmed" and data["deposit_status"] == "confirmed"
    assert data["payment_status"] == "partial" and data["balance_due"] == "35.00"
    assert Payment.objects.get(appointment=appt).is_deposit
    # não confirma duas vezes
    assert owner_api.post(f"/api/v1/appointments/{appt.pk}/confirm-deposit/").status_code == 409


def test_unpaid_deposit_expires_and_frees_slot(pub, deposit_on):
    ctx = deposit_on
    body = book(pub, ctx)
    with freeze_time(timezone.now() + timedelta(minutes=16)):
        assert services.expire_unpaid_deposits() == 1
    appt = Appointment.objects.get(code=body["code"])
    assert appt.status == "cancelled" and appt.deposit_status == D.EXPIRED
    book(pub, ctx)  # o horário voltou a ficar livre


def test_reported_deposit_is_not_expired_automatically(pub, deposit_on):
    ctx = deposit_on
    body = book(pub, ctx)
    pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/deposit/report/", {"token": body["token"]}, format="json")
    with freeze_time(timezone.now() + timedelta(minutes=30)):
        assert services.expire_unpaid_deposits() == 0
    assert Appointment.objects.get(code=body["code"]).status == "pending"


def test_cancel_after_deposit_then_refund_or_keep(pub, owner_api, deposit_on):
    ctx = deposit_on
    a1 = Appointment.objects.get(code=book(pub, ctx, 10)["code"])
    a2 = Appointment.objects.get(code=book(pub, ctx, 11)["code"])
    for a in (a1, a2):
        owner_api.post(f"/api/v1/appointments/{a.pk}/confirm-deposit/")
        r = owner_api.post(f"/api/v1/appointments/{a.pk}/cancel/", {"reason": "cliente pediu"}, format="json")
        assert r.json()["deposit_status"] == "refund_pending" and "settle_deposit" in r.json()["allowed_actions"]

    r = owner_api.post(f"/api/v1/appointments/{a1.pk}/settle-deposit/", {"refund": True}, format="json")
    assert r.status_code == 200 and r.json()["deposit_status"] == "refunded"
    assert Payment.objects.get(appointment=a1).status == Payment.Status.REFUNDED

    r = owner_api.post(f"/api/v1/appointments/{a2.pk}/settle-deposit/", {"refund": False}, format="json")
    assert r.json()["deposit_status"] == "forfeited"
    assert Payment.objects.get(appointment=a2).status == Payment.Status.CONFIRMED


def test_panel_booking_never_asks_deposit(owner_api, deposit_on, customer):
    ctx = deposit_on
    r = owner_api.post("/api/v1/appointments/", {
        "customer_id": str(customer.pk), "service_ids": [str(ctx.service.pk)],
        "start_at": at(future_weekday(2), 10).isoformat()}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["status"] == "confirmed" and r.json()["deposit_status"] == ""


def test_owner_can_confirm_without_deposit(pub, owner_api, deposit_on):
    appt = Appointment.objects.get(code=book(pub, deposit_on)["code"])
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/confirm/", {}, format="json")
    assert r.json()["status"] == "confirmed" and r.json()["deposit_status"] == ""
