"""Dois clientes tentando reservar o mesmo horário ao mesmo tempo."""

import threading

import pytest
from django.db import connection
from rest_framework.test import APIClient

from apps.appointments import services as appt_services
from apps.appointments.models import Appointment
from apps.core.exceptions import ConflictError
from apps.customers.models import Customer

from .conftest import at, future_weekday


def _run_parallel(fns):
    barrier = threading.Barrier(len(fns))
    results = [None] * len(fns)

    def wrap(i, fn):
        try:
            barrier.wait()
            results[i] = ("ok", fn())
        except Exception as exc:  # noqa: BLE001
            results[i] = ("error", exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=wrap, args=(i, fn)) for i, fn in enumerate(fns)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    return results


@pytest.mark.django_db(transaction=True)
def test_two_customers_same_slot_only_one_wins(ctx):
    c1 = Customer.objects.create(tenant=ctx.tenant, name="A", phone="11911111111")
    c2 = Customer.objects.create(tenant=ctx.tenant, name="B", phone="11922222222")
    start = at(future_weekday(1), 10)

    def booking(customer):
        return lambda: appt_services.create_appointment(
            tenant=ctx.tenant, customer=customer, services=[ctx.service], start_at=start, professional=ctx.professional
        )

    results = _run_parallel([booking(c1), booking(c2)] * 3)
    oks = [r for r in results if r[0] == "ok"]
    errors = [r for r in results if r[0] == "error"]
    assert len(oks) == 1
    assert all(isinstance(e[1], ConflictError) for e in errors), errors
    assert Appointment.objects.filter(professional=ctx.professional, start_at=start).count() == 1


@pytest.mark.django_db(transaction=True)
def test_parallel_public_bookings_via_api(ctx):
    start = at(future_weekday(1), 11).isoformat()

    def post(i):
        def call():
            r = APIClient().post(f"/api/v1/public/{ctx.tenant.slug}/appointments/", {
                "service_ids": [str(ctx.service.pk)], "professional_id": str(ctx.professional.pk), "start_at": start,
                "name": f"Cliente {i}", "phone": f"1199999000{i}", "accept_privacy": True,
            }, format="json")
            return r.status_code
        return call

    results = _run_parallel([post(i) for i in range(5)])
    codes = sorted(r[1] for r in results if r[0] == "ok")
    assert codes.count(201) == 1, codes
    assert all(c == 409 for c in codes if c != 201), codes
