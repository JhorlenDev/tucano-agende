"""Consultas de relatórios. Cada função retorna {"title", "columns", "rows", "summary"}."""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import ExtractHour, ExtractIsoWeekDay, TruncDate

from apps.appointments.models import Appointment, AppointmentItem
from apps.appointments.models import AppointmentStatus as S
from apps.finance.models import Payment
from apps.professionals.models import Professional
from apps.scheduling import engine

ZERO = Decimal("0.00")
WEEKDAYS = ["", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]


def _money(v):
    return f"{(v or ZERO):.2f}"


def _base(ctx):
    qs = Appointment.objects.filter(tenant=ctx["tenant"], start_at__gte=ctx["start"], start_at__lt=ctx["end"])
    if ctx.get("professional"):
        qs = qs.filter(professional_id=ctx["professional"])
    return qs


def appointments(ctx):
    tz = engine.tenant_tz(ctx["tenant"])
    rows = (
        _base(ctx).annotate(day=TruncDate("start_at", tzinfo=tz)).values("day")
        .annotate(
            total=Count("id"),
            completed=Count("id", filter=Q(status=S.COMPLETED)),
            cancelled=Count("id", filter=Q(status=S.CANCELLED)),
            no_show=Count("id", filter=Q(status=S.NO_SHOW)),
            scheduled=Count("id", filter=Q(status__in=[S.PENDING, S.CONFIRMED, S.WAITING, S.IN_PROGRESS])),
        ).order_by("day")
    )
    data = [[r["day"].strftime("%d/%m/%Y"), r["total"], r["completed"], r["scheduled"], r["cancelled"], r["no_show"]] for r in rows]
    totals = [sum(r[i] for r in data) for i in range(1, 6)]
    return {
        "title": "Atendimentos por período",
        "columns": ["Data", "Total", "Finalizados", "Agendados", "Cancelados", "Ausências"],
        "rows": data,
        "summary": dict(zip(["total", "completed", "scheduled", "cancelled", "no_show"], totals, strict=False)),
    }


def top_services(ctx):
    items = AppointmentItem.objects.filter(appointment__in=_base(ctx).filter(status=S.COMPLETED))
    rows = items.values("name").annotate(qty=Count("id"), revenue=Sum("price")).order_by("-qty", "name")
    return {
        "title": "Serviços mais realizados",
        "columns": ["Serviço", "Quantidade", "Valor de tabela (R$)"],
        "rows": [[r["name"], r["qty"], _money(r["revenue"])] for r in rows],
    }


def revenue_by_professional(ctx):
    rows = (
        _base(ctx).filter(status=S.COMPLETED).values("professional__name")
        .annotate(qty=Count("id"), billed=Sum("total"), received=Sum("amount_paid"), commission=Sum("commission_amount"))
        .order_by("-billed")
    )
    return {
        "title": "Receita por profissional",
        "columns": ["Profissional", "Atendimentos", "Faturado (R$)", "Recebido (R$)", "Comissão (R$)"],
        "rows": [[r["professional__name"], r["qty"], _money(r["billed"]), _money(r["received"]), _money(r["commission"])] for r in rows],
    }


def revenue_by_service(ctx):
    items = AppointmentItem.objects.filter(appointment__in=_base(ctx).filter(status=S.COMPLETED))
    rows = items.values("name").annotate(qty=Count("id"), revenue=Sum("price")).order_by("-revenue")
    return {
        "title": "Receita por serviço",
        "columns": ["Serviço", "Quantidade", "Receita (R$)"],
        "rows": [[r["name"], r["qty"], _money(r["revenue"])] for r in rows],
    }


def peak_hours(ctx):
    tz = engine.tenant_tz(ctx["tenant"])
    rows = (
        _base(ctx).exclude(status=S.CANCELLED)
        .annotate(wd=ExtractIsoWeekDay("start_at", tzinfo=tz), hour=ExtractHour("start_at", tzinfo=tz))
        .values("wd", "hour").annotate(qty=Count("id")).order_by("-qty", "wd", "hour")
    )
    return {
        "title": "Horários mais procurados",
        "columns": ["Dia da semana", "Hora", "Agendamentos"],
        "rows": [[WEEKDAYS[r["wd"]], f"{r['hour']:02d}:00", r["qty"]] for r in rows],
    }


def occupancy(ctx):
    tenant = ctx["tenant"]
    profs = Professional.objects.filter(tenant=tenant, is_active=True)
    if ctx.get("professional"):
        profs = profs.filter(pk=ctx["professional"])
    out = []
    for prof in profs:
        available = 0.0
        day = ctx["start_day"]
        while day <= ctx["end_day"]:
            for s, e in engine.working_intervals(tenant, prof, day):
                available += (e - s).total_seconds() / 60
            day += timedelta(days=1)
        booked = sum(
            (a.end_at - a.start_at).total_seconds() / 60
            for a in _base(ctx).filter(professional=prof).exclude(status__in=[S.CANCELLED, S.NO_SHOW]).only("start_at", "end_at")
        )
        rate = (booked / available * 100) if available else 0
        out.append([prof.name, int(available // 60), int(booked // 60), f"{rate:.1f}%"])
    return {
        "title": "Taxa de ocupação",
        "columns": ["Profissional", "Horas disponíveis", "Horas agendadas", "Ocupação"],
        "rows": out,
    }


def no_shows(ctx):
    rows = _base(ctx).filter(status=S.NO_SHOW).select_related("customer", "professional").order_by("-start_at")
    tz = engine.tenant_tz(ctx["tenant"])
    return {
        "title": "Ausências",
        "columns": ["Data", "Cliente", "Profissional", "Motivo"],
        "rows": [[a.start_at.astimezone(tz).strftime("%d/%m/%Y %H:%M"), a.customer.name, a.professional.name, a.no_show_reason] for a in rows],
    }


def cancellations(ctx):
    rows = _base(ctx).filter(status=S.CANCELLED).select_related("customer", "professional").order_by("-start_at")
    tz = engine.tenant_tz(ctx["tenant"])
    return {
        "title": "Cancelamentos",
        "columns": ["Data", "Cliente", "Profissional", "Motivo"],
        "rows": [[a.start_at.astimezone(tz).strftime("%d/%m/%Y %H:%M"), a.customer.name, a.professional.name, a.cancel_reason] for a in rows],
    }


def recurring_customers(ctx):
    rows = (
        _base(ctx).filter(status=S.COMPLETED).values("customer__name", "customer__phone")
        .annotate(visits=Count("id"), spent=Sum("amount_paid")).filter(visits__gte=2).order_by("-visits", "-spent")
    )
    return {
        "title": "Clientes recorrentes",
        "columns": ["Cliente", "Telefone", "Atendimentos", "Total pago (R$)"],
        "rows": [[r["customer__name"], r["customer__phone"], r["visits"], _money(r["spent"])] for r in rows],
    }


def commissions(ctx):
    rows = (
        _base(ctx).filter(status=S.COMPLETED).values("professional__name", "professional__commission_type", "professional__commission_value")
        .annotate(qty=Count("id"), base=Sum("total"), commission=Sum("commission_amount")).order_by("professional__name")
    )
    labels = {"none": "—", "percent": "%", "fixed": "fixo"}
    return {
        "title": "Comissões",
        "columns": ["Profissional", "Regra", "Atendimentos", "Base (R$)", "Comissão (R$)"],
        "rows": [
            [r["professional__name"],
             f"{r['professional__commission_value']} {labels.get(r['professional__commission_type'], '')}".strip(),
             r["qty"], _money(r["base"]), _money(r["commission"])]
            for r in rows
        ],
    }


def payments(ctx):
    qs = Payment.objects.filter(tenant=ctx["tenant"], paid_at__gte=ctx["start"], paid_at__lt=ctx["end"])
    rows = qs.values("method").annotate(qty=Count("id"), total=Sum("amount", filter=Q(status="confirmed")),
                                        refunded=Sum("amount", filter=Q(status="refunded"))).order_by("method")
    from apps.finance.models import PaymentMethod

    return {
        "title": "Recebimentos por forma de pagamento",
        "columns": ["Forma", "Lançamentos", "Recebido (R$)", "Estornado (R$)"],
        "rows": [[PaymentMethod(r["method"]).label, r["qty"], _money(r["total"]), _money(r["refunded"])] for r in rows],
    }


REPORTS = {
    "appointments": (appointments, False),
    "top-services": (top_services, False),
    "revenue-by-professional": (revenue_by_professional, True),
    "revenue-by-service": (revenue_by_service, True),
    "peak-hours": (peak_hours, False),
    "occupancy": (occupancy, False),
    "no-shows": (no_shows, False),
    "cancellations": (cancellations, False),
    "recurring-customers": (recurring_customers, False),
    "commissions": (commissions, True),
    "payments": (payments, True),
}

