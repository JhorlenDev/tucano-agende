"""Motor de disponibilidade do Tucano Agende.

Considera: horário do estabelecimento, jornada individual (com intervalos/almoço), folgas, férias,
bloqueios, feriados, agendamentos ativos (com buffers), antecedência mínima, limite máximo de dias,
intervalo de grade e fuso horário do estabelecimento.

Todas as datas/horas retornadas são `aware` no fuso do estabelecimento.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

Interval = tuple[datetime, datetime]


# ---------------------------------------------------------------- utilidades de intervalo
def merge(intervals: Iterable[Interval]) -> list[Interval]:
    result: list[Interval] = []
    for start, end in sorted(i for i in intervals if i[1] > i[0]):
        if result and start <= result[-1][1]:
            result[-1] = (result[-1][0], max(result[-1][1], end))
        else:
            result.append((start, end))
    return result


def intersect(a: Sequence[Interval], b: Sequence[Interval]) -> list[Interval]:
    out = []
    for s1, e1 in a:
        for s2, e2 in b:
            s, e = max(s1, s2), min(e1, e2)
            if e > s:
                out.append((s, e))
    return merge(out)


def subtract(base: Sequence[Interval], remove: Sequence[Interval]) -> list[Interval]:
    result = list(merge(base))
    for rs, re_ in merge(remove):
        nxt = []
        for s, e in result:
            if re_ <= s or rs >= e:
                nxt.append((s, e))
                continue
            if rs > s:
                nxt.append((s, rs))
            if re_ < e:
                nxt.append((re_, e))
        result = nxt
    return result


def overlaps(a: Interval, b: Interval) -> bool:
    return a[0] < b[1] and b[0] < a[1]


# ---------------------------------------------------------------- regras
@dataclass(frozen=True)
class ServiceBundle:
    duration: timedelta
    buffer_before: timedelta
    buffer_after: timedelta

    @classmethod
    def from_services(cls, services) -> ServiceBundle:
        services = list(services)
        if not services:
            raise ValueError("Ao menos um serviço é necessário.")
        return cls(
            duration=timedelta(minutes=sum(s.duration_minutes for s in services)),
            buffer_before=timedelta(minutes=max(s.buffer_before_minutes for s in services)),
            buffer_after=timedelta(minutes=max(s.buffer_after_minutes for s in services)),
        )

    def block_for(self, start: datetime) -> Interval:
        return start - self.buffer_before, start + self.duration + self.buffer_after


def get_booking_settings(tenant):
    from apps.tenants.models import BookingSettings

    obj, _ = BookingSettings.objects.get_or_create(tenant=tenant)
    return obj


def tenant_tz(tenant) -> ZoneInfo:
    return ZoneInfo(tenant.timezone or "America/Sao_Paulo")


def local_today(tenant, now: datetime | None = None) -> date:
    return (now or timezone.now()).astimezone(tenant_tz(tenant)).date()


def _day_bounds(day: date, tz: ZoneInfo) -> Interval:
    start = datetime.combine(day, time.min, tzinfo=tz)
    return start, start + timedelta(days=1)


def _to_intervals(rows, day: date, tz: ZoneInfo) -> list[Interval]:
    return merge(
        (datetime.combine(day, r.start_time, tzinfo=tz), datetime.combine(day, r.end_time, tzinfo=tz)) for r in rows
    )


def working_intervals(tenant, professional, day: date) -> list[Interval]:
    """Janelas de trabalho do profissional no dia, já descontadas folgas/férias/bloqueios/feriados."""
    from apps.scheduling.models import Holiday, TimeOff, WorkingHours
    from apps.tenants.models import BusinessHours

    tz = tenant_tz(tenant)
    if Holiday.objects.filter(tenant=tenant, date=day, closed=True).exists():
        return []

    weekday = day.weekday()
    business = _to_intervals(BusinessHours.objects.filter(tenant=tenant, weekday=weekday), day, tz)
    if not business:
        return []

    prof_hours = WorkingHours.objects.filter(tenant=tenant, professional=professional)
    if prof_hours.exists():
        personal = _to_intervals(prof_hours.filter(weekday=weekday), day, tz)
        work = intersect(business, personal)
    else:
        work = business
    if not work:
        return []

    day_start, day_end = _day_bounds(day, tz)
    offs = TimeOff.objects.filter(tenant=tenant, start_at__lt=day_end, end_at__gt=day_start).filter(
        professional__isnull=True
    ) | TimeOff.objects.filter(
        tenant=tenant, professional=professional, start_at__lt=day_end, end_at__gt=day_start
    )
    return subtract(work, [(o.start_at.astimezone(tz), o.end_at.astimezone(tz)) for o in offs])


def busy_intervals(professional, start: datetime, end: datetime, exclude_appointment_id=None) -> list[Interval]:
    from apps.appointments.models import ACTIVE_STATUSES, Appointment

    qs = Appointment.objects.filter(
        professional=professional,
        status__in=ACTIVE_STATUSES,
        block_start__lt=end,
        block_end__gt=start,
    )
    if exclude_appointment_id:
        qs = qs.exclude(pk=exclude_appointment_id)
    return [(a.block_start, a.block_end) for a in qs.only("block_start", "block_end")]


def booking_window(tenant, now: datetime | None = None) -> tuple[datetime, date]:
    """(início mais cedo permitido, último dia permitido) para agendamento público."""
    now = now or timezone.now()
    cfg = get_booking_settings(tenant)
    earliest = now + timedelta(minutes=cfg.min_advance_minutes)
    last_day = local_today(tenant, now) + timedelta(days=cfg.max_days_ahead)
    return earliest, last_day


def available_slots(
    tenant,
    professional,
    services,
    day: date,
    *,
    public: bool = True,
    now: datetime | None = None,
    exclude_appointment_id=None,
) -> list[datetime]:
    now = now or timezone.now()
    tz = tenant_tz(tenant)
    cfg = get_booking_settings(tenant)
    bundle = ServiceBundle.from_services(services)

    if public:
        earliest, last_day = booking_window(tenant, now)
        if day < local_today(tenant, now) or day > last_day:
            return []
    else:
        earliest = now - timedelta(minutes=cfg.late_tolerance_minutes)

    work = working_intervals(tenant, professional, day)
    if not work:
        return []
    day_start, day_end = _day_bounds(day, tz)
    busy = busy_intervals(
        professional, day_start - timedelta(hours=12), day_end + timedelta(hours=12), exclude_appointment_id
    )

    step = cfg.slot_interval_minutes
    slots: list[datetime] = []
    for ws, we in work:
        minutes = ws.hour * 60 + ws.minute
        offset = (-minutes) % step
        t = ws.replace(second=0, microsecond=0) + timedelta(minutes=offset)
        while t + bundle.duration <= we:
            if t >= earliest and not any(overlaps(bundle.block_for(t), b) for b in busy):
                slots.append(t)
            t += timedelta(minutes=step)
    return slots


def check_slot(
    tenant,
    professional,
    services,
    start: datetime,
    *,
    public: bool,
    now: datetime | None = None,
    exclude_appointment_id=None,
) -> str | None:
    """Retorna None se o horário estiver livre; caso contrário, o motivo."""
    now = now or timezone.now()
    tz = tenant_tz(tenant)
    cfg = get_booking_settings(tenant)
    bundle = ServiceBundle.from_services(services)
    start = start.astimezone(tz)
    end = start + bundle.duration

    if public:
        earliest, last_day = booking_window(tenant, now)
        if start < now:
            return "Não é possível agendar em um horário que já passou."
        if start < earliest:
            return "Este horário não respeita a antecedência mínima do estabelecimento."
        if start.date() > last_day:
            return "Data além do limite permitido para agendamento."
        minutes = start.hour * 60 + start.minute
        if minutes % cfg.slot_interval_minutes or start.second or start.microsecond:
            return "Horário fora da grade de horários disponíveis."
    elif start < now - timedelta(minutes=cfg.late_tolerance_minutes):
        return "Não é possível agendar em um horário que já passou."

    work = working_intervals(tenant, professional, start.date())
    if not any(ws <= start and end <= we for ws, we in work):
        return "Horário fora da disponibilidade do profissional."

    block = bundle.block_for(start)
    if busy_intervals(professional, block[0], block[1], exclude_appointment_id):
        return "Este horário acabou de ficar indisponível. Escolha outro."
    return None


def validate_professional_services(professional, services, *, public: bool) -> str | None:
    if not professional.is_active:
        return "Profissional inativo."
    if public and not professional.accepts_online_booking:
        return "Este profissional não aceita agendamentos online."
    enabled = set(professional.services.values_list("pk", flat=True))
    for service in services:
        if not service.is_active:
            return f"O serviço '{service.name}' está indisponível."
        if public and not service.online_booking:
            return f"O serviço '{service.name}' não está disponível para agendamento online."
        if service.pk not in enabled:
            return f"{professional.public_name} não realiza o serviço '{service.name}'."
    return None


def eligible_professionals(tenant, services, *, public: bool):
    from apps.professionals.models import Professional

    qs = Professional.objects.filter(tenant=tenant, is_active=True)
    if public:
        qs = qs.filter(accepts_online_booking=True)
    for service in services:
        qs = qs.filter(services=service)
    return list(qs.distinct().order_by("sort_order", "name"))
