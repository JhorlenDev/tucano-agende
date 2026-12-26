from datetime import timedelta

import pytest
from freezegun import freeze_time

from apps.appointments import services as appt_services
from apps.notifications.models import Notification
from apps.notifications.providers import ProviderError
from apps.notifications.services import deliver, queue_notification
from apps.notifications.tasks import schedule_reminders

from .conftest import at, future_weekday

pytestmark = pytest.mark.django_db


@pytest.fixture
def appt(ctx, customer, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        a, _ = appt_services.create_appointment(tenant=ctx.tenant, customer=customer, services=[ctx.service],
                                                start_at=at(future_weekday(1), 10), professional=ctx.professional)
    return a


def test_confirmation_and_professional_notifications_sent_via_simulation(appt):
    notes = Notification.objects.filter(appointment=appt)
    assert set(notes.values_list("event", flat=True)) == {"appointment_confirmed", "professional_new_booking"}
    assert all(n.status == "sent" and n.provider == "simulation" for n in notes)


def test_idempotency_prevents_duplicates(ctx, appt, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        first = queue_notification(tenant=ctx.tenant, event="appointment_confirmed", recipient="11999999999",
                                   message="x", idempotency_key="k1")
        second = queue_notification(tenant=ctx.tenant, event="appointment_confirmed", recipient="11999999999",
                                    message="x", idempotency_key="k1")
    assert first is not None and second is None
    assert Notification.objects.filter(idempotency_key="k1").count() == 1


def test_cancel_sends_cancellation(appt, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        appt_services.transition(appt, "cancel")
    assert Notification.objects.filter(appointment=appt, event="appointment_cancelled").count() == 1


def test_reminders_scheduled_once_per_offset(appt, django_capture_on_commit_callbacks):
    with freeze_time(appt.start_at - timedelta(hours=24) + timedelta(minutes=2)):
        with django_capture_on_commit_callbacks(execute=True):
            assert schedule_reminders() == 1
            assert schedule_reminders() == 0  # idempotente
    with freeze_time(appt.start_at - timedelta(hours=2) + timedelta(minutes=1)):
        with django_capture_on_commit_callbacks(execute=True):
            assert schedule_reminders() == 1
    assert Notification.objects.filter(appointment=appt, event="appointment_reminder").count() == 2


def test_reminder_skipped_if_cancelled_before_send(ctx, appt):
    n = Notification.objects.create(tenant=ctx.tenant, appointment=appt, event="appointment_reminder",
                                    recipient="11999999999", message="x", idempotency_key="rem-x")
    appt_services.transition(appt, "cancel")
    deliver(Notification.objects.get(pk=n.pk))
    assert Notification.objects.get(pk=n.pk).status == "skipped"


def test_no_notifications_without_plan_feature(plan_basic, django_capture_on_commit_callbacks):
    from apps.customers.models import Customer

    from .conftest import make_tenant

    t = make_tenant("solo-x", plan_basic)
    c = Customer.objects.create(tenant=t.tenant, name="C", phone="11988887777")
    with django_capture_on_commit_callbacks(execute=True):
        appt_services.create_appointment(tenant=t.tenant, customer=c, services=[t.service],
                                         start_at=at(future_weekday(1), 10), professional=t.professional)
    assert Notification.objects.filter(tenant=t.tenant).count() == 0


def test_retry_and_failure_tracking(ctx, monkeypatch):
    class Failing:
        name = "failing"

        def is_configured(self):
            return True

        def send(self, **kw):
            raise ProviderError("timeout")

    monkeypatch.setattr("apps.notifications.providers.get_provider", lambda: Failing())
    n = Notification.objects.create(tenant=ctx.tenant, event="appointment_confirmed", recipient="11999999999",
                                    message="x", idempotency_key="fail-1", max_attempts=2)
    with pytest.raises(ProviderError):
        deliver(n)
    n.refresh_from_db()
    assert n.attempts == 1 and n.status == "queued" and n.last_error == "timeout"
    deliver(n)
    n.refresh_from_db()
    assert n.attempts == 2 and n.status == "failed"


def test_whatsapp_provider_falls_back_to_simulation_without_credentials(settings):
    from apps.notifications.providers import get_provider

    settings.NOTIFICATION_PROVIDER = "whatsapp_cloud"
    settings.WHATSAPP_CLOUD_TOKEN = ""
    assert get_provider().name == "simulation"
