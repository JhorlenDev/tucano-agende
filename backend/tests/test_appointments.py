from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from freezegun import freeze_time

from apps.appointments import services as appt_services
from apps.appointments.models import Appointment, AppointmentEvent
from apps.core.exceptions import BusinessRuleError, ConflictError

from .conftest import add_member, at, auth, future_weekday

pytestmark = pytest.mark.django_db


def book(ctx, customer, hh=10, mm=0, day=None, **kw):
    appt, _ = appt_services.create_appointment(
        tenant=ctx.tenant, customer=customer, services=[ctx.service], start_at=at(day or future_weekday(1), hh, mm),
        professional=ctx.professional, **kw,
    )
    return appt


def test_manual_create_via_api_with_new_customer(owner_api, ctx):
    r = owner_api.post("/api/v1/appointments/", {
        "new_customer": {"name": "João", "phone": "11 91234-5678"},
        "service_ids": [str(ctx.service.pk)],
        "professional_id": str(ctx.professional.pk),
        "start_at": at(future_weekday(1), 10).isoformat(),
        "internal_notes": "Prefere máquina 2",
    }, format="json")
    assert r.status_code == 201, r.content
    body = r.json()
    assert body["status"] == "confirmed"
    assert body["total"] == "50.00"
    assert body["customer"]["name"] == "João"
    assert body["events"][0]["action"] == "created"


def test_overlap_rejected(ctx, customer):
    book(ctx, customer, 10)
    with pytest.raises(ConflictError):
        book(ctx, customer, 10)
    with pytest.raises(ConflictError):  # sobreposição parcial (fora da grade, via painel)
        book(ctx, customer, 10, 15)


def test_db_exclusion_constraint_blocks_overlap_even_bypassing_engine(ctx, customer):
    from django.db import IntegrityError, transaction

    appt = book(ctx, customer, 10)
    clone = Appointment(
        tenant=ctx.tenant, code="ZZZZ9999", customer=customer, professional=ctx.professional,
        start_at=appt.start_at + timedelta(minutes=10), end_at=appt.end_at + timedelta(minutes=10),
        block_start=appt.start_at + timedelta(minutes=10), block_end=appt.end_at + timedelta(minutes=10),
    )
    with pytest.raises(IntegrityError), transaction.atomic():
        clone.save()


def test_outside_availability_rejected(ctx, customer):
    with pytest.raises(ConflictError):
        book(ctx, customer, 7)
    with pytest.raises(ConflictError):
        book(ctx, customer, 17, 45)  # termina após 18:00


def test_inactive_professional_rejected(ctx, customer):
    ctx.professional.is_active = False
    ctx.professional.save()
    with pytest.raises(BusinessRuleError):
        book(ctx, customer)


def test_full_operational_flow(owner_api, ctx, customer):
    appt = book(ctx, customer, 10)
    base = f"/api/v1/appointments/{appt.pk}"
    r = owner_api.post(f"{base}/check-in/", {}, format="json")
    assert r.status_code == 200 and r.json()["status"] == "waiting"
    r = owner_api.post(f"{base}/start/", {}, format="json")
    assert r.json()["status"] == "in_progress" and r.json()["started_at"]
    r = owner_api.post(f"{base}/finish/", {"notes": "Tudo certo", "discount": "5.00"}, format="json")
    body = r.json()
    assert body["status"] == "completed" and body["total"] == "45.00" and body["payment_status"] == "pending"
    r = owner_api.post(f"{base}/payments/", {"payments": [{"method": "pix", "amount": "45.00"}]}, format="json")
    assert r.status_code == 201 and r.json()["payment_status"] == "paid"
    actions = list(AppointmentEvent.objects.filter(appointment=appt).values_list("action", flat=True))
    assert actions == ["created", "check_in", "start", "finish", "payment"]


def test_start_directly_from_confirmed(owner_api, ctx, customer):
    appt = book(ctx, customer)
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/start/", {}, format="json")
    assert r.json()["status"] == "in_progress"


@pytest.mark.parametrize("first,second", [("finish", None), ("cancel", "start"), ("cancel", "check-in")])
def test_invalid_transitions_blocked(owner_api, ctx, customer, first, second):
    appt = book(ctx, customer)
    base = f"/api/v1/appointments/{appt.pk}"
    r = owner_api.post(f"{base}/{first}/", {}, format="json")
    if second is None:
        assert r.status_code == 409
        assert r.json()["error"]["code"] == "invalid_transition"
    else:
        assert r.status_code == 200
        assert owner_api.post(f"{base}/{second}/", {}, format="json").status_code == 409


def test_cancel_frees_slot_and_records_reason(owner_api, ctx, customer):
    appt = book(ctx, customer, 10)
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/cancel/", {"reason": "Cliente pediu"}, format="json")
    assert r.json()["status"] == "cancelled"
    ev = AppointmentEvent.objects.get(appointment=appt, action="cancel")
    assert ev.reason == "Cliente pediu" and ev.actor == ctx.owner
    book(ctx, customer, 10)  # horário liberado


def test_no_show_respects_tolerance(owner_api, ctx, customer):
    day = future_weekday(1)
    appt = book(ctx, customer, 10, day=day)
    with freeze_time(at(day, 10, 5)):
        r = owner_api.post(f"/api/v1/appointments/{appt.pk}/no-show/", {}, format="json")
        assert r.status_code == 400
    with freeze_time(at(day, 10, 20)):
        r = owner_api.post(f"/api/v1/appointments/{appt.pk}/no-show/", {"reason": "Não apareceu"}, format="json")
        assert r.status_code == 200 and r.json()["status"] == "no_show"


def test_reschedule_keeps_history(owner_api, ctx, customer):
    appt = book(ctx, customer, 10)
    new_start = at(future_weekday(1), 15)
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/reschedule/", {"start_at": new_start.isoformat(), "reason": "Trânsito"}, format="json")
    assert r.status_code == 200, r.content
    appt.refresh_from_db()
    assert appt.start_at == new_start and appt.reschedule_count == 1
    ev = AppointmentEvent.objects.get(appointment=appt, action="reschedule")
    assert ev.data["before"]["start_at"].startswith(at(future_weekday(1), 10).isoformat()[:16])
    assert ev.reason == "Trânsito"


def test_reschedule_into_conflict_rejected(owner_api, ctx, customer):
    book(ctx, customer, 15)
    appt = book(ctx, customer, 10)
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/reschedule/", {"start_at": at(future_weekday(1), 15).isoformat()}, format="json")
    assert r.status_code == 409


def test_discount_requires_permission(api, ctx, customer):
    user, _m, prof = add_member(ctx, "professional", "pro@a.test", with_professional=True)
    appt, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                               start_at=at(future_weekday(1), 11), professional=prof)
    auth(api, user)
    api.post(f"/api/v1/appointments/{appt.pk}/start/", {}, format="json")
    r = api.post(f"/api/v1/appointments/{appt.pk}/finish/", {"discount": "10.00"}, format="json")
    assert r.status_code == 403
    r = api.post(f"/api/v1/appointments/{appt.pk}/finish/", {}, format="json")
    assert r.status_code == 200


def test_finish_with_changed_services_recomputes_total(owner_api, ctx, customer):
    from apps.services.models import Service

    extra = Service.objects.create(tenant=ctx.tenant, name="Barba", price=Decimal("30"), duration_minutes=20)
    appt = book(ctx, customer)
    owner_api.post(f"/api/v1/appointments/{appt.pk}/start/", {}, format="json")
    r = owner_api.post(f"/api/v1/appointments/{appt.pk}/finish/", {
        "service_ids": [str(ctx.service.pk), str(extra.pk)], "surcharge": "5.00"}, format="json")
    assert r.json()["total"] == "85.00"


def test_panel_cannot_book_in_the_past(ctx, customer):
    yesterday = timezone.now() - timedelta(days=1)
    with pytest.raises(ConflictError):
        appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                         start_at=yesterday.replace(minute=0, second=0, microsecond=0),
                                         professional=ctx.professional)


def test_list_filters_by_date(owner_api, ctx, customer):
    day = future_weekday(1)
    book(ctx, customer, 10, day=day)
    book(ctx, customer, 10, day=future_weekday(2))
    r = owner_api.get("/api/v1/appointments/", {"date": day.isoformat()})
    assert r.json()["count"] == 1
