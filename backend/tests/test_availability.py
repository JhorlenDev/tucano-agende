from datetime import time, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.appointments import services as appt_services
from apps.scheduling import engine
from apps.scheduling.models import Holiday, TimeOff, WorkingHours
from apps.services.models import Service
from apps.tenants.models import BusinessHours

from .conftest import TZ, at, future_weekday

pytestmark = pytest.mark.django_db


def hhmm(slots):
    return [s.astimezone(TZ).strftime("%H:%M") for s in slots]


def test_slots_follow_business_hours_and_interval(ctx):
    day = future_weekday(1)
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day))
    assert slots[0] == "09:00"
    assert slots[-1] == "17:30"  # serviço de 30 min precisa terminar até 18:00
    assert len(slots) == 18


@pytest.mark.parametrize("interval,expected_count", [(5, 103), (10, 52), (15, 35), (20, 26), (60, 9)])
def test_configurable_slot_interval(ctx, interval, expected_count):
    cfg = engine.get_booking_settings(ctx.tenant)
    cfg.slot_interval_minutes = interval
    cfg.save()
    slots = engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], future_weekday(1))
    assert len(slots) == expected_count


def test_professional_working_hours_and_lunch_break(ctx):
    day = future_weekday(1)
    WorkingHours.objects.create(tenant=ctx.tenant, professional=ctx.professional, weekday=day.weekday(), start_time=time(10), end_time=time(12))
    WorkingHours.objects.create(tenant=ctx.tenant, professional=ctx.professional, weekday=day.weekday(), start_time=time(13), end_time=time(15))
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day))
    assert slots == ["10:00", "10:30", "11:00", "11:30", "13:00", "13:30", "14:00", "14:30"]


def test_professional_day_off_when_no_hours_that_weekday(ctx):
    day = future_weekday(1)
    WorkingHours.objects.create(tenant=ctx.tenant, professional=ctx.professional, weekday=(day.weekday() + 1) % 7,
                                start_time=time(9), end_time=time(18))
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day) == []


def test_professional_hours_limited_to_business_hours(ctx):
    day = future_weekday(1)
    WorkingHours.objects.create(tenant=ctx.tenant, professional=ctx.professional, weekday=day.weekday(), start_time=time(7), end_time=time(10))
    assert hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day)) == ["09:00", "09:30"]


def test_closed_day_has_no_slots(ctx):
    day = future_weekday(6)
    BusinessHours.objects.filter(tenant=ctx.tenant, weekday=6).delete()
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day) == []


def test_holiday_blocks_day(ctx):
    day = future_weekday(1)
    Holiday.objects.create(tenant=ctx.tenant, date=day, name="Feriado")
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day) == []


def test_vacation_and_manual_block(ctx):
    day = future_weekday(1)
    TimeOff.objects.create(tenant=ctx.tenant, professional=ctx.professional, kind="block", start_at=at(day, 9), end_at=at(day, 12))
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day))
    assert slots[0] == "12:00"
    vac_day = future_weekday(2)
    TimeOff.objects.create(tenant=ctx.tenant, professional=ctx.professional, kind="vacation",
                           start_at=at(vac_day, 0), end_at=at(vac_day + timedelta(days=5), 0))
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], vac_day) == []


def test_tenant_wide_block_applies_to_all(ctx):
    day = future_weekday(1)
    TimeOff.objects.create(tenant=ctx.tenant, professional=None, start_at=at(day, 14), end_at=at(day, 18))
    assert hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day))[-1] == "13:30"


def test_existing_appointment_and_buffers_block_slots(ctx, customer):
    day = future_weekday(1)
    svc = Service.objects.create(tenant=ctx.tenant, name="Química", price=Decimal("100"), duration_minutes=60,
                                 buffer_before_minutes=0, buffer_after_minutes=30)
    svc.professionals.add(ctx.professional)
    appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[svc], start_at=at(day, 10),
                                     professional=ctx.professional)
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day))
    # 10:00-11:00 + 30 min de buffer => livre a partir de 11:30
    assert "09:30" in slots and "10:00" not in slots and "11:00" not in slots and "11:30" in slots


def test_multiple_services_sum_duration(ctx):
    day = future_weekday(1)
    svc2 = Service.objects.create(tenant=ctx.tenant, name="Barba", price=Decimal("30"), duration_minutes=60)
    svc2.professionals.add(ctx.professional)
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service, svc2], day))
    assert slots[-1] == "16:30"  # 90 min


def test_min_advance_and_max_days(ctx):
    cfg = engine.get_booking_settings(ctx.tenant)
    cfg.max_days_ahead = 3
    cfg.save()
    far = timezone.now().astimezone(TZ).date() + timedelta(days=10)
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], far) == []
    # antecedência mínima
    day = future_weekday(1)
    now = at(day, 8)
    cfg.min_advance_minutes = 120
    cfg.max_days_ahead = 60
    cfg.save()
    slots = hhmm(engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], day, now=now))
    assert slots[0] == "10:00"


def test_past_days_have_no_public_slots(ctx):
    yesterday = timezone.now().astimezone(TZ).date() - timedelta(days=1)
    assert engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], yesterday) == []


def test_tenant_timezone_respected(ctx):
    ctx.tenant.timezone = "America/Manaus"
    ctx.tenant.save()
    slots = engine.available_slots(ctx.tenant, ctx.professional, [ctx.service], future_weekday(1))
    assert str(slots[0].tzinfo) == "America/Manaus"
    assert slots[0].hour == 9


def test_validate_professional_services(ctx):
    other_svc = Service.objects.create(tenant=ctx.tenant, name="Outro", price=Decimal("10"), duration_minutes=30)
    assert "não realiza" in engine.validate_professional_services(ctx.professional, [other_svc], public=True)
    ctx.professional.is_active = False
    assert engine.validate_professional_services(ctx.professional, [ctx.service], public=True) == "Profissional inativo."


def test_availability_endpoint_any_professional(owner_api, ctx):
    day = future_weekday(1)
    r = owner_api.get("/api/v1/availability/", {"date": day.isoformat(), "services": str(ctx.service.pk)})
    assert r.status_code == 200
    body = r.json()
    assert body["duration_minutes"] == 30
    assert body["slots"][0]["time"] == "09:00"
