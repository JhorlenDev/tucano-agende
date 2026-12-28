import pytest
from django.core.management import call_command

from apps.appointments.models import Appointment
from apps.customers.models import Customer
from apps.finance.models import Expense
from apps.services.models import Service
from apps.tenants.models import Tenant


@pytest.mark.django_db
def test_seed_clean_keeps_only_two_tenants_with_basic_data(settings):
    settings.DEBUG = True
    Tenant.objects.create(name="Outro", slug="outro-negocio")
    call_command("seed_demo", "--clean")
    assert set(Tenant.objects.values_list("slug", flat=True)) == {"salao-ana", "barbearia-joao"}
    assert Service.objects.count() > 0
    assert Customer.objects.count() == 0
    assert Appointment.objects.count() == 0
    assert Expense.objects.count() == 0
