import pytest

from apps.appointments import services as appt_services

from .conftest import add_member, at, auth, future_weekday

pytestmark = pytest.mark.django_db


def test_professional_cannot_manage_catalog_or_team(api, ctx):
    user, _m, _p = add_member(ctx, "professional", "p@a.test", with_professional=True)
    auth(api, user)
    assert api.get("/api/v1/services/").status_code == 200
    assert api.post("/api/v1/services/", {"name": "X", "price": "1", "duration_minutes": 10}, format="json").status_code == 403
    assert api.post("/api/v1/professionals/", {"name": "Y"}, format="json").status_code == 403
    assert api.get("/api/v1/team/").status_code == 403
    assert api.get("/api/v1/finance/summary/").status_code == 403
    assert api.patch("/api/v1/tenants/current/", {"name": "Hack"}, format="json").status_code == 403


def test_professional_sees_only_own_appointments_and_customers(api, ctx, customer):
    from apps.customers.models import Customer

    user, _m, prof = add_member(ctx, "professional", "p@a.test", with_professional=True)
    other_customer = Customer.objects.create(tenant=ctx.tenant, name="Outro", phone="11933332222")
    mine, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                               start_at=at(future_weekday(1), 10), professional=prof)
    theirs, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=other_customer, services=[ctx.service],
                                                 start_at=at(future_weekday(1), 10), professional=ctx.professional)
    auth(api, user)
    ids = {a["id"] for a in api.get("/api/v1/appointments/").json()["results"]}
    assert ids == {str(mine.pk)}
    assert api.get(f"/api/v1/appointments/{theirs.pk}/").status_code == 404
    assert api.post(f"/api/v1/appointments/{theirs.pk}/start/", {}, format="json").status_code == 404
    customers = {c["id"] for c in api.get("/api/v1/customers/").json()["results"]}
    assert customers == {str(customer.pk)}


def test_professional_cannot_book_for_colleague(api, ctx, customer):
    user, _m, _prof = add_member(ctx, "professional", "p@a.test", with_professional=True)
    auth(api, user)
    r = api.post("/api/v1/appointments/", {"customer_id": str(customer.pk), "service_ids": [str(ctx.service.pk)],
                                           "professional_id": str(ctx.professional.pk),
                                           "start_at": at(future_weekday(1), 10).isoformat()}, format="json")
    assert r.status_code == 403


def test_professional_manages_only_own_availability(api, ctx):
    user, _m, prof = add_member(ctx, "professional", "p@a.test", with_professional=True)
    auth(api, user)
    body = {"hours": [{"weekday": 1, "start_time": "10:00", "end_time": "16:00"}]}
    assert api.put(f"/api/v1/availability/working-hours/{prof.pk}/", body, format="json").status_code == 200
    assert api.put(f"/api/v1/availability/working-hours/{ctx.professional.pk}/", body, format="json").status_code == 403


def test_permission_override_revokes_default(api, ctx):
    user, _m, _p = add_member(ctx, "professional", "p@a.test", with_professional=True,
                              permissions={"earnings.view_own": False})
    auth(api, user)
    assert api.get("/api/v1/finance/my-earnings/").status_code == 403


def test_owner_only_permissions_cannot_be_granted(api, ctx):
    user, _m, _p = add_member(ctx, "receptionist", "r@a.test", permissions={"team.manage": True})
    auth(api, user)
    assert api.get("/api/v1/team/").status_code == 403


def test_receptionist_sees_all_agendas(api, ctx, customer):
    appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                     start_at=at(future_weekday(1), 10), professional=ctx.professional)
    user, _m, _p = add_member(ctx, "receptionist", "r@a.test")
    auth(api, user)
    assert api.get("/api/v1/appointments/").json()["count"] == 1


def test_owner_adds_team_member(owner_api, ctx):
    r = owner_api.post("/api/v1/team/", {"full_name": "Carla", "email": "carla@a.test", "role": "professional",
                                         "create_professional": True}, format="json")
    assert r.status_code == 201, r.content
    assert r.json()["temporary_password"]
    assert r.json()["professional_id"]
