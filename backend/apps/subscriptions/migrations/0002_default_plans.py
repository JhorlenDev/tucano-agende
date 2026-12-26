from decimal import Decimal

from django.db import migrations

PLANS = [
    {
        "slug": "individual", "name": "Individual", "sort_order": 1, "price_monthly": Decimal("39.90"),
        "description": "Para quem atende sozinho(a): página exclusiva, agenda, serviços, clientes e financeiro básico.",
        "max_professionals": 1, "max_users": 1, "is_default": True,
        "features": {},
    },
    {
        "slug": "profissional", "name": "Profissional", "sort_order": 2, "price_monthly": Decimal("79.90"),
        "description": "Para pequenas equipes: mais profissionais, relatórios, comissões, notificações e personalização.",
        "max_professionals": 5, "max_users": 6,
        "features": {"reports": True, "commissions": True, "notifications": True, "custom_branding": True,
                     "receptionist": True, "exports": True},
    },
    {
        "slug": "empresarial", "name": "Empresarial", "sort_order": 3, "price_monthly": Decimal("149.90"),
        "description": "Equipes maiores com permissões avançadas, relatórios completos e recursos adicionais.",
        "max_professionals": 20, "max_users": 30,
        "features": {"reports": True, "commissions": True, "notifications": True, "custom_branding": True,
                     "receptionist": True, "exports": True, "advanced_permissions": True},
    },
]


def create_plans(apps, schema_editor):
    Plan = apps.get_model("subscriptions", "Plan")
    for data in PLANS:
        Plan.objects.update_or_create(slug=data["slug"], defaults={**data, "trial_days": 14, "is_active": True})


class Migration(migrations.Migration):
    dependencies = [("subscriptions", "0001_initial")]
    operations = [migrations.RunPython(create_plans, migrations.RunPython.noop)]
