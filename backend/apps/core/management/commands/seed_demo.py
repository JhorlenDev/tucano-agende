"""Popula o ambiente de DESENVOLVIMENTO com três estabelecimentos independentes.

Uso: python manage.py seed_demo [--reset]
Nunca execute em produção (o comando recusa quando DEBUG=False, salvo --i-know-this-is-not-production).
"""

import random
from datetime import time, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.appointments.models import Appointment, AppointmentEvent, AppointmentItem
from apps.appointments.models import AppointmentStatus as S
from apps.appointments.services import recompute_payment_status
from apps.core.utils import generate_code
from apps.customers.models import Customer
from apps.finance.models import Expense, Payment
from apps.notifications.services import get_settings as notification_settings
from apps.professionals.models import Professional
from apps.scheduling import engine
from apps.scheduling.models import TimeOff, WorkingHours
from apps.services.models import Service, ServiceCategory
from apps.showcase.models import Review
from apps.subscriptions.models import Plan, Subscription
from apps.tenants.models import BookingSettings, BusinessHours, Membership, Role, Tenant

DEMO_PASSWORD = "Demo@2026"
ADMIN_EMAIL = "admin@tucanoagende.dev"

FIRST = ["Ana", "Bruno", "Carla", "Diego", "Eduarda", "Felipe", "Gabriela", "Henrique", "Isabela", "João Pedro",
         "Larissa", "Marcos", "Natália", "Otávio", "Patrícia", "Rafael", "Sabrina", "Thiago", "Vanessa", "Yuri"]
CATEGORY_ICON = {"Cabelo": "scissors", "Kids": "baby", "Mãos": "hand", "Pés": "footprints", "Coloração": "palette", "Tratamentos": "droplets"}
REVIEW_COMMENTS = [
    "Atendimento impecável, saí muito satisfeito(a)!",
    "Pontual e caprichoso. Já marquei o próximo.",
    "Ambiente agradável e equipe muito atenciosa.",
    "Gostei bastante do resultado.",
    "Ótimo, só demorou um pouco para começar.",
    "",
    "Recomendo! Profissional muito cuidadoso.",
    "Preço justo e serviço de qualidade.",
]
LAST = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Costa", "Pereira", "Almeida", "Ferreira", "Rodrigues"]

TENANTS = [
    {
        "slug": "barbearia-joao", "name": "Barbearia do João", "segment": "barbershop", "mode": "team", "plan": "profissional",
        "color": "#0f766e", "phone": "11940001001", "city": "São Paulo", "state": "SP", "address": "Rua Augusta, 1200",
        "description": "Cortes clássicos e modernos no coração da Augusta. Café e cerveja gelada por conta da casa.",
        "owner": ("João Batista", "joao@barbearia.demo"), "owner_is_professional": True,
        "hours": [(d, time(9), time(19)) for d in range(0, 5)] + [(5, time(8), time(16))],
        "categories": {"Cabelo": ["Corte masculino", "Corte degradê"], "Kids": ["Corte infantil"]},
        "social": {"instagram": "barbeariajoao_demo"},
        "services": [("Corte masculino", "45.00", 30, 0), ("Corte infantil", "35.00", 30, 0), ("Corte degradê", "55.00", 40, 5)],
        "pros": [("Pedro Henrique", "pedro@barbearia.demo", "Degradê e navalhado", "percent", "40")],
        "staff": [],
    },
    {
        "slug": "studio-bella", "name": "Studio Bella", "segment": "nails", "mode": "solo", "plan": "individual",
        "color": "#be185d", "phone": "21940002002", "city": "Rio de Janeiro", "state": "RJ", "address": "Rua Visconde de Pirajá, 300 — sala 12",
        "description": "Nail design com atendimento individual e hora marcada.",
        "owner": ("Isabella Martins", "bella@studiobella.demo"), "owner_is_professional": True,
        "hours": [(d, time(10), time(19)) for d in range(1, 6)],
        "categories": {"Mãos": ["Manicure", "Alongamento em gel"], "Pés": ["Pedicure"]},
        "social": {"instagram": "studiobella_demo", "tiktok": "studiobella_demo"},
        "services": [("Manicure", "40.00", 45, 0), ("Pedicure", "45.00", 50, 0), ("Alongamento em gel", "150.00", 120, 10)],
        "pros": [],
        "staff": [],
    },
    {
        "slug": "salao-ana", "name": "Salão da Ana", "segment": "salon", "mode": "team", "plan": "empresarial",
        "color": "#7c3aed", "phone": "31940003003", "city": "Belo Horizonte", "state": "MG", "address": "Av. Getúlio Vargas, 850",
        "description": "Cabelo, cor e tratamentos com uma equipe apaixonada pelo que faz.",
        "owner": ("Ana Paula Rocha", "ana@salaoana.demo"), "owner_is_professional": False,
        "hours": [(d, time(9), time(12)) for d in range(0, 5)] + [(d, time(13), time(19)) for d in range(0, 5)] + [(5, time(9), time(17))],
        "categories": {"Cabelo": ["Corte feminino", "Escova"], "Coloração": ["Tintura"], "Tratamentos": ["Hidratação"]},
        "social": {"instagram": "salaodaana_demo", "facebook": "salaodaana.demo"},
        "services": [("Corte feminino", "80.00", 60, 0), ("Escova", "60.00", 45, 0), ("Hidratação", "90.00", 60, 0), ("Tintura", "180.00", 120, 15)],
        "pros": [
            ("Carla Mendes", "carla@salaoana.demo", "Cortes e escova", "percent", "45"),
            ("Fernanda Dias", None, "Coloração", "percent", "40"),
            ("Juliana Reis", None, "Tratamentos capilares", "fixed", "25.00"),
        ],
        "staff": [("Rita Recepção", "recepcao@salaoana.demo", Role.RECEPTIONIST)],
    },
]


CLEAN_SLUGS = {"salao-ana", "barbearia-joao"}


class Command(BaseCommand):
    help = "Cria dados de demonstração (somente desenvolvimento)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Remove os estabelecimentos de demonstração antes.")
        parser.add_argument("--i-know-this-is-not-production", action="store_true", dest="force")
        parser.add_argument(
            "--clean", action="store_true",
            help="Apaga TODOS os estabelecimentos e cria só Salão da Ana e Barbearia do João, "
                 "com dados básicos e serviços (sem clientes, agendamentos, avaliações ou despesas).",
        )

    def handle(self, *args, reset=False, force=False, clean=False, **opts):
        if not settings.DEBUG and not force:
            raise CommandError("seed_demo é apenas para desenvolvimento (DEBUG=False). Abortado.")
        random.seed(42)
        with transaction.atomic():
            if clean:
                self._wipe_all()
            elif reset:
                self._reset()
            self._admin()
            specs = [t for t in TENANTS if t["slug"] in CLEAN_SLUGS] if clean else TENANTS
            for spec in specs:
                if Tenant.objects.filter(slug=spec["slug"]).exists():
                    self.stdout.write(f"• {spec['name']} já existe (use --reset para recriar)")
                    continue
                self._tenant(spec, basic_only=clean)
        self.stdout.write(self.style.SUCCESS("Dados de demonstração prontos. Senha de todos os usuários: " + DEMO_PASSWORD))

    def _reset(self):
        slugs = [t["slug"] for t in TENANTS]
        for t in Tenant.objects.filter(slug__in=slugs):
            Payment.objects.filter(tenant=t).delete()
            Appointment.objects.filter(tenant=t).delete()
            t.delete()
        emails = [t["owner"][1] for t in TENANTS] + [p[1] for t in TENANTS for p in t["pros"] if p[1]] + \
                 [s[1] for t in TENANTS for s in t["staff"]]
        User.objects.filter(email__in=emails).delete()
        self.stdout.write("Dados de demonstração anteriores removidos.")

    def _wipe_all(self):
        """Remove todos os estabelecimentos (e usuários sem vínculo). Só roda com DEBUG=True."""
        for t in Tenant.objects.all():
            Payment.objects.filter(tenant=t).delete()
            Appointment.objects.filter(tenant=t).delete()
            t.delete()
        User.objects.filter(is_superuser=False, is_platform_admin=False, memberships__isnull=True).delete()
        self.stdout.write("Todos os estabelecimentos foram removidos.")

    def _admin(self):
        if not User.objects.filter(email=ADMIN_EMAIL).exists():
            User.objects.create_superuser(email=ADMIN_EMAIL, password=DEMO_PASSWORD, full_name="Equipe Tucano Dev")
            self.stdout.write(f"✓ Superadmin {ADMIN_EMAIL}")

    def _user(self, name, email):
        user = User.objects.filter(email=email).first()
        if user is None:
            user = User.objects.create_user(email=email, password=DEMO_PASSWORD, full_name=name,
                                            phone=f"119{random.randint(10000000, 99999999)}")
        return user

    def _tenant(self, spec, basic_only=False):
        now = timezone.now()
        t = Tenant.objects.create(
            name=spec["name"], slug=spec["slug"], segment=spec["segment"], operation_mode=spec["mode"],
            primary_color=spec["color"], phone=spec["phone"], whatsapp=spec["phone"], address_line=spec["address"],
            address_city=spec["city"], address_state=spec["state"], description=spec["description"],
            onboarding_completed=True, **spec.get("social", {}),
        )
        BookingSettings.objects.create(tenant=t, slot_interval_minutes=15 if spec["segment"] == "barbershop" else 30,
                                       min_advance_minutes=30, max_days_ahead=45)
        notification_settings(t)
        plan = Plan.objects.get(slug=spec["plan"])
        if spec["plan"] == "individual":
            Subscription.objects.create(tenant=t, plan=plan, status=Subscription.Status.TRIALING,
                                        trial_ends_at=now + timedelta(days=10))
        else:
            Subscription.objects.create(tenant=t, plan=plan, status=Subscription.Status.ACTIVE,
                                        current_period_end=now + timedelta(days=20))
        for wd, start, end in spec["hours"]:
            BusinessHours.objects.create(tenant=t, weekday=wd, start_time=start, end_time=end)

        owner = self._user(*spec["owner"])
        owner_m = Membership.objects.create(user=owner, tenant=t, role=Role.OWNER)
        pros = []
        if spec["owner_is_professional"]:
            pros.append(Professional.objects.create(tenant=t, name=owner.full_name, membership=owner_m, phone=owner.phone,
                                                    email=owner.email, specialties="Todos os serviços"))
        for name, email, spec_txt, ctype, cval in spec["pros"]:
            membership = None
            if email:
                membership = Membership.objects.create(user=self._user(name, email), tenant=t, role=Role.PROFESSIONAL)
            pros.append(Professional.objects.create(tenant=t, name=name, membership=membership, specialties=spec_txt,
                                                    commission_type=ctype, commission_value=Decimal(cval),
                                                    phone=f"119{random.randint(10000000, 99999999)}"))
        for name, email, role in spec["staff"]:
            Membership.objects.create(user=self._user(name, email), tenant=t, role=role)

        cats = {}
        for cat_name, names in spec["categories"].items():
            cat = ServiceCategory.objects.create(tenant=t, name=cat_name, icon=CATEGORY_ICON.get(cat_name, ""))
            for n in names:
                cats[n] = cat
        services = []
        for i, (name, price, dur, buffer_after) in enumerate(spec["services"]):
            s = Service.objects.create(tenant=t, name=name, price=Decimal(price), duration_minutes=dur,
                                       buffer_after_minutes=buffer_after, category=cats.get(name), sort_order=i)
            services.append(s)
        # vínculo serviço ↔ profissional
        for s in services:
            if spec["slug"] == "salao-ana":
                mapping = {"Corte feminino": [0], "Escova": [0, 2], "Hidratação": [2], "Tintura": [1]}
                s.professionals.set([pros[i] for i in mapping[s.name]])
            else:
                s.professionals.set(pros)
        if spec["slug"] == "salao-ana":  # Juliana trabalha só à tarde
            for wd in range(0, 5):
                WorkingHours.objects.create(tenant=t, professional=pros[2], weekday=wd, start_time=time(13), end_time=time(19))
        if basic_only:
            self.stdout.write(self.style.SUCCESS(f"✓ {t.name} → /agendar/{t.slug} (somente dados básicos)"))
            return
        # férias de exemplo
        TimeOff.objects.create(tenant=t, professional=pros[-1], kind=TimeOff.Kind.BLOCK,
                               start_at=now + timedelta(days=3), end_at=now + timedelta(days=3, hours=2), reason="Curso")

        customers = []
        for i in range(10):
            name = f"{FIRST[(i * 3 + len(t.slug)) % len(FIRST)]} {LAST[(i * 7) % len(LAST)]}"
            customers.append(Customer.objects.create(tenant=t, name=name, phone=f"119{70000000 + i * 1111 + len(t.slug) * 13:08d}"))

        self._appointments(t, pros, services, customers, owner)
        self._reviews(t)
        Expense.objects.create(tenant=t, description="Aluguel", category="rent", amount=Decimal("1800.00"),
                               date=timezone.localdate().replace(day=5), created_by=owner)
        Expense.objects.create(tenant=t, description="Produtos", category="supplies", amount=Decimal("320.50"),
                               date=timezone.localdate() - timedelta(days=6), created_by=owner)
        self.stdout.write(self.style.SUCCESS(f"✓ {t.name} → /agendar/{t.slug}"))

    def _reviews(self, t):
        """Avaliações fictícias de demonstração em parte dos atendimentos já finalizados."""
        done = list(Appointment.objects.filter(tenant=t, status=S.COMPLETED).order_by("-start_at")[:40])
        for i, appt in enumerate(random.sample(done, k=min(len(done), 14))):
            r = Review.objects.create(
                tenant=t, appointment=appt, rating=random.choice([5, 5, 5, 5, 4, 4, 3]),
                comment=REVIEW_COMMENTS[i % len(REVIEW_COMMENTS)],
            )
            Review.objects.filter(pk=r.pk).update(created_at=appt.end_at + timedelta(hours=random.randint(1, 30)))

    def _appointments(self, t, pros, services, customers, owner):
        tz = engine.tenant_tz(t)
        today = timezone.now().astimezone(tz).date()
        now = timezone.now()
        for offset in range(-14, 8):
            day = today + timedelta(days=offset)
            for prof in pros:
                work = engine.working_intervals(t, prof, day)
                if not work:
                    continue
                cursor = work[0][0] + timedelta(minutes=random.choice([0, 30, 60]))
                for _ in range(random.randint(2, 4)):
                    prof_services = [s for s in services if prof in s.professionals.all()]
                    if not prof_services:
                        break
                    svc = random.choice(prof_services)
                    bundle = engine.ServiceBundle.from_services([svc])
                    start = cursor
                    end = start + bundle.duration
                    if not any(ws <= start and end <= we for ws, we in work):
                        break
                    cursor = end + bundle.buffer_after + timedelta(minutes=random.choice([0, 30, 60]))
                    if engine.busy_intervals(prof, *bundle.block_for(start)):
                        continue
                    self._create(t, prof, svc, random.choice(customers), start, bundle, owner, now, offset)

    def _create(self, t, prof, svc, customer, start, bundle, owner, now, offset):
        end = start + bundle.duration
        if end < now:
            status = random.choices([S.COMPLETED, S.NO_SHOW, S.CANCELLED], weights=[80, 8, 12])[0]
        elif start < now < end:
            status = S.IN_PROGRESS
        elif offset == 0 and start < now + timedelta(hours=1):
            status = random.choice([S.WAITING, S.CONFIRMED])
        else:
            status = random.choices([S.CONFIRMED, S.PENDING], weights=[90, 10])[0]
        block = bundle.block_for(start)
        appt = Appointment.objects.create(
            tenant=t, code=generate_code(8), customer=customer, professional=prof, start_at=start, end_at=end,
            block_start=block[0], block_end=block[1], status=status, subtotal=svc.price, total=svc.price,
            source=random.choice([Appointment.Source.ONLINE, Appointment.Source.PANEL]), created_by=owner,
        )
        AppointmentItem.objects.create(appointment=appt, service=svc, name=svc.name, price=svc.price,
                                       duration_minutes=svc.duration_minutes)
        AppointmentEvent.objects.create(appointment=appt, action="created", to_status=status, actor_type="system",
                                        data={"seed": True})
        if status == S.COMPLETED:
            appt.started_at, appt.finished_at = start + timedelta(minutes=random.randint(0, 10)), end
            appt.commission_amount = prof.commission_for(appt.total)
            appt.save()
            if random.random() < 0.85:
                Payment.objects.create(tenant=t, appointment=appt, method=random.choice(["pix", "cash", "credit_card", "debit_card"]),
                                       amount=appt.total, paid_at=end + timedelta(minutes=5), received_by=owner)
            recompute_payment_status(appt)
        elif status == S.IN_PROGRESS:
            appt.started_at = start
            appt.save()
        elif status == S.CANCELLED:
            appt.cancelled_at, appt.cancel_reason = start - timedelta(hours=5), "Imprevisto do cliente"
            appt.save()
        elif status == S.NO_SHOW:
            appt.no_show_reason = "Não compareceu"
            appt.save()
        elif status == S.WAITING:
            appt.checked_in_at = now
            appt.save()
