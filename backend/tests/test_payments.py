from decimal import Decimal

import pytest

from apps.appointments import services as appt_services
from apps.finance.models import Payment

from .conftest import add_member, at, auth, future_weekday

pytestmark = pytest.mark.django_db


@pytest.fixture
def finished(ctx, customer):
    ctx.professional.commission_type = "percent"
    ctx.professional.commission_value = Decimal("40")
    ctx.professional.save()
    appt, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                               start_at=at(future_weekday(1), 10), professional=ctx.professional)
    appt_services.transition(appt, "start")
    return appt_services.finish(appt)


def test_finish_does_not_mark_as_paid(finished):
    assert finished.status == "completed"
    assert finished.payment_status == "pending"


def test_commission_percent_and_fixed(ctx, customer, finished):
    assert finished.commission_amount == Decimal("20.00")
    ctx.professional.commission_type = "fixed"
    ctx.professional.commission_value = Decimal("12.50")
    ctx.professional.save()
    appt, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                               start_at=at(future_weekday(1), 14), professional=ctx.professional)
    appt_services.transition(appt, "start")
    assert appt_services.finish(appt).commission_amount == Decimal("12.50")


def test_split_and_partial_payments(owner_api, finished):
    url = f"/api/v1/appointments/{finished.pk}/payments/"
    r = owner_api.post(url, {"payments": [{"method": "cash", "amount": "20.00"}]}, format="json")
    assert r.json()["payment_status"] == "partial" and r.json()["balance_due"] == "30.00"
    r = owner_api.post(url, {"payments": [{"method": "pix", "amount": "10.00"}, {"method": "credit_card", "amount": "20.00"}]}, format="json")
    assert r.json()["payment_status"] == "paid"
    assert Payment.objects.filter(appointment=finished).count() == 3


def test_overpayment_rejected(owner_api, finished):
    r = owner_api.post(f"/api/v1/appointments/{finished.pk}/payments/", {"payments": [{"method": "pix", "amount": "60.00"}]}, format="json")
    assert r.status_code == 400


def test_refund_updates_status(owner_api, finished):
    owner_api.post(f"/api/v1/appointments/{finished.pk}/payments/", {"payments": [{"method": "pix", "amount": "50.00"}]}, format="json")
    pay = Payment.objects.get(appointment=finished)
    r = owner_api.post(f"/api/v1/finance/payments/{pay.pk}/refund/", {"reason": "Cobrança duplicada"}, format="json")
    assert r.status_code == 200 and r.json()["status"] == "refunded"
    finished.refresh_from_db()
    assert finished.payment_status == "refunded" and finished.amount_paid == 0
    assert owner_api.post(f"/api/v1/finance/payments/{pay.pk}/refund/", {"reason": "de novo"}, format="json").status_code == 409


def test_cannot_pay_cancelled(owner_api, ctx, customer):
    appt, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                               start_at=at(future_weekday(1), 16), professional=ctx.professional)
    appt_services.transition(appt, "cancel")
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/payments/", {"payments": [{"method": "pix", "amount": "10"}]}, format="json")
    assert r.status_code == 400


def test_finance_summary(owner_api, finished):
    owner_api.post(f"/api/v1/appointments/{finished.pk}/payments/", {"payments": [{"method": "pix", "amount": "30.00"}]}, format="json")
    owner_api.post("/api/v1/finance/expenses/", {"description": "Produtos", "amount": "10.00", "date": finished.start_at.date().isoformat(), "category": "supplies"}, format="json")
    day = finished.start_at.date().isoformat()
    from django.utils import timezone

    today = timezone.localdate().isoformat()
    r = owner_api.get("/api/v1/finance/summary/", {"date_from": min(day, today), "date_to": max(day, today)})
    body = r.json()
    assert body["expected_revenue"] == "50.00"
    assert body["received_revenue"] == "30.00"
    assert body["pending_payments"] == "20.00"
    assert body["commissions"] == "20.00"
    assert body["expenses"] == "10.00"


def test_receptionist_registers_payment_but_cannot_see_finance(api, ctx, finished):
    user, _m, _p = add_member(ctx, "receptionist", "recep@a.test")
    auth(api, user)
    r = api.post(f"/api/v1/appointments/{finished.pk}/payments/", {"payments": [{"method": "cash", "amount": "50"}]}, format="json")
    assert r.status_code == 201
    assert api.get("/api/v1/finance/summary/").status_code == 403
