from datetime import timedelta

import pytest
from django.utils import timezone
from freezegun import freeze_time
from rest_framework.test import APIClient

from apps.appointments.models import Appointment
from apps.customers.models import Customer
from apps.professionals.models import Professional

from .conftest import at, future_weekday

pytestmark = pytest.mark.django_db


@pytest.fixture
def pub():
    return APIClient()


def booking_payload(ctx, hh=10, **kw):
    return {"service_ids": [str(ctx.service.pk)], "start_at": at(future_weekday(1), hh).isoformat(),
            "name": "Paula Lima", "phone": "(11) 97777-6666", "accept_privacy": True, **kw}


def test_public_tenant_and_catalog(pub, ctx):
    r = pub.get(f"/api/v1/public/{ctx.tenant.slug}/")
    assert r.status_code == 200 and r.json()["name"] == ctx.tenant.name
    services = pub.get(f"/api/v1/public/{ctx.tenant.slug}/services/").json()
    assert [s["name"] for s in services] == ["Corte"]
    profs = pub.get(f"/api/v1/public/{ctx.tenant.slug}/professionals/", {"services": str(ctx.service.pk)}).json()
    assert len(profs) == 1 and "phone" not in profs[0]


def test_no_tenant_listing_or_search_endpoint(pub, ctx):
    assert pub.get("/api/v1/public/").status_code == 404
    assert pub.get("/api/v1/tenants/").status_code in (401, 404)


def test_unknown_or_disabled_slug_404(pub, ctx):
    assert pub.get("/api/v1/public/nao-existe/").status_code == 404
    ctx.tenant.public_page_enabled = False
    ctx.tenant.save()
    assert pub.get(f"/api/v1/public/{ctx.tenant.slug}/").status_code == 404


def test_hidden_services_not_listed(pub, ctx):
    ctx.service.online_booking = False
    ctx.service.save()
    assert pub.get(f"/api/v1/public/{ctx.tenant.slug}/services/").json() == []


def test_book_with_any_professional_and_receive_token(pub, ctx):
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json")
    assert r.status_code == 201, r.content
    body = r.json()
    assert body["code"] and body["token"] and body["professional"]
    assert body["customer_phone"].endswith("6666") and "97777" not in body["customer_phone"]
    appt = Appointment.objects.get(code=body["code"])
    assert appt.source == "online" and appt.public_token_hash != body["token"]


def test_booking_reuses_customer_by_phone(pub, ctx):
    Customer.objects.create(tenant=ctx.tenant, name="Paula", phone="11977776666")
    pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json")
    assert Customer.objects.filter(tenant=ctx.tenant).count() == 1


def test_public_cannot_book_past_or_off_grid(pub, ctx):
    past = (timezone.now() - timedelta(hours=3)).replace(minute=0, second=0, microsecond=0)
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", {**booking_payload(ctx), "start_at": past.isoformat()}, format="json")
    assert r.status_code == 409
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/",
                 {**booking_payload(ctx), "start_at": at(future_weekday(1), 10, 10).isoformat()}, format="json")
    assert r.status_code == 409


def test_public_cannot_book_professional_from_other_tenant(pub, ctx, other):
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/",
                 booking_payload(ctx, professional_id=str(other.professional.pk)), format="json")
    assert r.status_code == 400


def test_public_requires_privacy_consent(pub, ctx):
    r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx, accept_privacy=False), format="json")
    assert r.status_code == 400


def test_lookup_requires_token_or_phone_generic_error(pub, ctx):
    body = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json").json()
    base = f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/"
    assert pub.get(base, {"token": body["token"]}).status_code == 200
    assert pub.post(base, {"phone": "11977776666"}, format="json").status_code == 200
    wrong_phone = pub.post(base, {"phone": "11900000000"}, format="json")
    wrong_code = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/XXXXXXXX/", {"phone": "11977776666"}, format="json")
    assert wrong_phone.status_code == wrong_code.status_code == 404
    assert wrong_phone.json() == wrong_code.json()  # sem enumeração
    assert pub.get(base).status_code == 404


def test_code_not_valid_across_tenants(pub, ctx, other):
    body = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json").json()
    r = pub.get(f"/api/v1/public/{other.tenant.slug}/appointments/{body['code']}/", {"token": body["token"]})
    assert r.status_code == 404


def test_customer_cancel_and_reschedule(pub, ctx):
    body = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json").json()
    base = f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}"
    r = pub.post(f"{base}/reschedule/", {"token": body["token"], "start_at": at(future_weekday(1), 14).isoformat()}, format="json")
    assert r.status_code == 200, r.content
    assert "T14:00" in r.json()["start_at"]
    r = pub.post(f"{base}/cancel/", {"token": body["token"], "reason": "Imprevisto"}, format="json")
    assert r.status_code == 200 and r.json()["status"] == "cancelled"


def test_customer_change_window_enforced(pub, ctx):
    day = future_weekday(1)
    body = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json").json()
    with freeze_time(at(day, 9)):  # 1h antes; mínimo configurado = 2h
        r = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/cancel/", {"token": body["token"]}, format="json")
        assert r.status_code == 400


def test_calendar_ics(pub, ctx):
    body = pub.post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", booking_payload(ctx), format="json").json()
    r = pub.get(f"/api/v1/public/{ctx.tenant.slug}/appointments/{body['code']}/calendar.ics", {"token": body["token"]})
    assert r.status_code == 200 and b"BEGIN:VEVENT" in r.content


def test_public_availability(pub, ctx):
    r = pub.get(f"/api/v1/public/{ctx.tenant.slug}/availability/", {"date": future_weekday(1).isoformat(),
                                                                    "services": str(ctx.service.pk), "professional": "any"})
    assert r.status_code == 200 and r.json()["slots"][0]["time"] == "09:00"


def test_inactive_professional_not_offered(pub, ctx):
    Professional.objects.filter(pk=ctx.professional.pk).update(is_active=False)
    assert pub.get(f"/api/v1/public/{ctx.tenant.slug}/services/").json() == []


def test_public_plans_lists_only_active(api):
    from apps.subscriptions.models import Plan

    Plan.objects.filter(slug="empresarial").update(is_active=False)
    r = api.get("/api/v1/plans/")
    assert r.status_code == 200
    slugs = [p["slug"] for p in r.json()]
    assert "empresarial" not in slugs and "individual" in slugs
