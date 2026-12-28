"""Regras de negócio dos agendamentos. As views apenas chamam estas funções."""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.core.exceptions import BusinessRuleError, ConflictError
from apps.core.utils import generate_code, generate_token, hash_token
from apps.professionals.models import Professional
from apps.scheduling import engine

from . import state_machine
from .models import ACTIVE_STATUSES, Appointment, AppointmentEvent, AppointmentItem, PaymentStatus
from .models import AppointmentStatus as S

ZERO = Decimal("0.00")
OVERLAP_CONSTRAINT = "appt_no_overlap_per_professional"


def _notify(appointment_id, event: str):
    from apps.notifications.services import dispatch_appointment_event

    transaction.on_commit(lambda: dispatch_appointment_event(appointment_id, event))


def _new_code() -> str:
    for _ in range(10):
        code = generate_code(8)
        if not Appointment.objects.filter(code=code).exists():
            return code
    raise RuntimeError("Não foi possível gerar código único")


def log_event(appointment, action, *, actor=None, actor_type="user", from_status="", to_status="", reason="", data=None):
    return AppointmentEvent.objects.create(
        appointment=appointment,
        action=action,
        actor=actor if actor and getattr(actor, "is_authenticated", False) else None,
        actor_type=actor_type,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        data=data or {},
    )


def _snapshot(appt: Appointment) -> dict:
    tz = engine.tenant_tz(appt.tenant)
    return {
        "start_at": appt.start_at.astimezone(tz).isoformat(),
        "end_at": appt.end_at.astimezone(tz).isoformat(),
        "professional_id": str(appt.professional_id),
        "professional": str(appt.professional),
    }


def _save_guarded(appt: Appointment, **kwargs):
    """Salva protegendo contra violação da exclusion constraint (corrida)."""
    try:
        with transaction.atomic():
            appt.save(**kwargs)
    except IntegrityError as exc:
        if OVERLAP_CONSTRAINT in str(exc):
            raise ConflictError(
                "Este horário acabou de ser reservado por outra pessoa. Escolha outro horário.",
                code="slot_taken",
            )
        raise


def _pick_professional(tenant, services, start, *, public, exclude_appointment_id=None):
    candidates = engine.eligible_professionals(tenant, services, public=public)
    if not candidates:
        raise BusinessRuleError("Nenhum profissional realiza os serviços selecionados.")
    day = start.astimezone(engine.tenant_tz(tenant)).date()
    load = dict(
        Appointment.objects.filter(
            professional__in=candidates, status__in=ACTIVE_STATUSES, start_at__date=day
        )
        .values_list("professional")
        .annotate(n=Count("id"))
    )
    candidates.sort(key=lambda p: (load.get(p.pk, 0), p.sort_order, p.name))
    for prof in candidates:
        if engine.check_slot(
            tenant, prof, services, start, public=public, exclude_appointment_id=exclude_appointment_id
        ) is None:
            return prof
    raise ConflictError("Nenhum profissional disponível neste horário. Escolha outro.", code="slot_taken")


@transaction.atomic
def create_appointment(
    *,
    tenant,
    customer,
    services: list,
    start_at: datetime,
    professional: Professional | None = None,
    source: str = Appointment.Source.PANEL,
    actor=None,
    customer_notes: str = "",
    internal_notes: str = "",
) -> tuple[Appointment, str | None]:
    """Cria o agendamento com revalidação atômica. Retorna (agendamento, token público|None)."""
    public = source == Appointment.Source.ONLINE
    if not services:
        raise BusinessRuleError("Selecione ao menos um serviço.")
    if customer.tenant_id != tenant.id or any(s.tenant_id != tenant.id for s in services):
        raise BusinessRuleError("Dados inválidos para este estabelecimento.")

    if professional is None:
        professional = _pick_professional(tenant, services, start_at, public=public)
    elif professional.tenant_id != tenant.id:
        raise BusinessRuleError("Profissional inválido.")

    # Serializa reservas concorrentes do mesmo profissional
    professional = Professional.objects.select_for_update().get(pk=professional.pk, tenant=tenant)

    reason = engine.validate_professional_services(professional, services, public=public)
    if reason:
        raise BusinessRuleError(reason)
    reason = engine.check_slot(tenant, professional, services, start_at, public=public)
    if reason:
        raise ConflictError(reason, code="slot_unavailable")

    bundle = engine.ServiceBundle.from_services(services)
    block_start, block_end = bundle.block_for(start_at)
    subtotal = sum((s.price for s in services), ZERO)
    cfg = engine.get_booking_settings(tenant)
    status = S.PENDING if (public and cfg.require_manual_confirmation) else S.CONFIRMED
    deposit = ZERO
    if public and cfg.deposit_active and subtotal > ZERO:
        deposit = max((subtotal * cfg.deposit_percent / Decimal(100)).quantize(Decimal("0.01")), Decimal("0.01"))
        status = S.PENDING  # só vale depois que o sinal for conferido

    token = generate_token() if public else None
    appt = Appointment(
        tenant=tenant,
        code=_new_code(),
        customer=customer,
        professional=professional,
        start_at=start_at,
        end_at=start_at + bundle.duration,
        block_start=block_start,
        block_end=block_end,
        status=status,
        source=source,
        subtotal=subtotal,
        total=subtotal,
        customer_notes=customer_notes[:500],
        internal_notes=internal_notes,
        public_token_hash=hash_token(token) if token else "",
        created_by=actor if actor and getattr(actor, "is_authenticated", False) else None,
    )
    if deposit > ZERO:
        appt.deposit_amount = deposit
        appt.deposit_status = Appointment.DepositStatus.AWAITING
        appt.deposit_due_at = timezone.now() + timedelta(minutes=cfg.deposit_hold_minutes)
    _save_guarded(appt)
    AppointmentItem.objects.bulk_create(
        [
            AppointmentItem(
                appointment=appt, service=s, name=s.name, price=s.price, duration_minutes=s.duration_minutes, position=i
            )
            for i, s in enumerate(services)
        ]
    )
    log_event(
        appt,
        "created",
        actor=actor,
        actor_type="customer" if public else "user",
        to_status=status,
        data={"source": source, **_snapshot(appt), "services": [s.name for s in services]},
    )
    _notify(appt.pk, "created")
    return appt, token


def _lock(appt: Appointment) -> Appointment:
    return Appointment.objects.select_for_update().select_related("professional", "customer", "tenant").get(pk=appt.pk)


@transaction.atomic
def transition(appt: Appointment, action: str, *, actor=None, actor_type="user", reason="", data=None) -> Appointment:
    appt = _lock(appt)
    previous = appt.status
    target = state_machine.next_status(previous, action)
    now = timezone.now()

    if action == "check_in":
        appt.checked_in_at = now
    elif action == "start":
        appt.started_at = now
    elif action == "no_show":
        cfg = engine.get_booking_settings(appt.tenant)
        limit = appt.start_at + timedelta(minutes=cfg.late_tolerance_minutes)
        if now < limit:
            raise BusinessRuleError(
                f"A ausência só pode ser registrada após a tolerância de {cfg.late_tolerance_minutes} min."
            )
        appt.no_show_reason = reason[:300]
    elif action == "cancel":
        appt.cancelled_at = now
        appt.cancel_reason = reason[:300]

    D = Appointment.DepositStatus
    if action == "cancel" and appt.deposit_status == D.CONFIRMED:
        appt.deposit_status = D.REFUND_PENDING  # o estabelecimento decide: devolver ou reter
    elif action == "no_show" and appt.deposit_status == D.CONFIRMED:
        appt.deposit_status = D.FORFEITED  # falta: o sinal fica com o estabelecimento
    elif action == "confirm" and appt.deposit_status in (D.AWAITING, D.REPORTED):
        appt.deposit_status = D.NONE  # confirmado sem exigir o sinal (decisão do estabelecimento)
    elif action == "cancel" and appt.deposit_status in (D.AWAITING, D.REPORTED):
        appt.deposit_status = D.EXPIRED if actor_type == "system" else D.NONE

    appt.status = target
    appt.save()
    log_event(appt, action, actor=actor, actor_type=actor_type, from_status=previous, to_status=target, reason=reason, data=data)
    if action == "cancel":
        _notify(appt.pk, "cancelled")
    elif action == "confirm":
        _notify(appt.pk, "confirmed")
    return appt


@transaction.atomic
def finish(
    appt: Appointment,
    *,
    actor=None,
    notes: str = "",
    services: list | None = None,
    discount: Decimal = ZERO,
    surcharge: Decimal = ZERO,
    can_adjust: bool = False,
) -> Appointment:
    appt = _lock(appt)
    previous = appt.status
    target = state_machine.next_status(previous, "finish")
    if (discount or surcharge) and not can_adjust:
        raise BusinessRuleError("Você não tem permissão para aplicar desconto ou acréscimo.", status_code=403)

    changes = {}
    if services is not None:
        if not services:
            raise BusinessRuleError("Informe ao menos um serviço realizado.")
        if any(s.tenant_id != appt.tenant_id for s in services):
            raise BusinessRuleError("Serviço inválido.")
        old = list(appt.items.values_list("name", flat=True))
        appt.items.all().delete()
        AppointmentItem.objects.bulk_create(
            [
                AppointmentItem(
                    appointment=appt, service=s, name=s.name, price=s.price, duration_minutes=s.duration_minutes, position=i
                )
                for i, s in enumerate(services)
            ]
        )
        appt.subtotal = sum((s.price for s in services), ZERO)
        changes["services"] = {"before": old, "after": [s.name for s in services]}

    if discount < 0 or surcharge < 0:
        raise BusinessRuleError("Desconto e acréscimo não podem ser negativos.")
    if discount > appt.subtotal + surcharge:
        raise BusinessRuleError("O desconto não pode ser maior que o valor do atendimento.")

    now = timezone.now()
    appt.discount = discount
    appt.surcharge = surcharge
    appt.total = appt.subtotal - discount + surcharge
    appt.finished_at = now
    if not appt.started_at:
        appt.started_at = now
    appt.completion_notes = notes[:2000]
    appt.commission_amount = appt.professional.commission_for(appt.total)
    appt.status = target
    recompute_payment_status(appt, save=False)
    appt.save()
    real_minutes = int((appt.finished_at - appt.started_at).total_seconds() // 60)
    log_event(
        appt,
        "finish",
        actor=actor,
        from_status=previous,
        to_status=target,
        data={**changes, "discount": str(discount), "surcharge": str(surcharge), "real_minutes": real_minutes},
    )
    return appt


@transaction.atomic
def reschedule(
    appt: Appointment,
    *,
    start_at: datetime,
    professional: Professional | None = None,
    actor=None,
    actor_type="user",
    reason: str = "",
    public: bool = False,
) -> Appointment:
    appt = _lock(appt)
    if appt.status not in state_machine.RESCHEDULABLE:
        raise BusinessRuleError("Este agendamento não pode mais ser remarcado.", status_code=409)
    services = [i.service for i in appt.items.select_related("service") if i.service is not None]
    if not services:
        raise BusinessRuleError("Os serviços deste agendamento não existem mais.")

    target_prof = professional or appt.professional
    if target_prof.tenant_id != appt.tenant_id:
        raise BusinessRuleError("Profissional inválido.")
    target_prof = Professional.objects.select_for_update().get(pk=target_prof.pk)
    if target_prof.pk != appt.professional_id:
        Professional.objects.select_for_update().get(pk=appt.professional_id)

    reason_err = engine.validate_professional_services(target_prof, services, public=public)
    if reason_err:
        raise BusinessRuleError(reason_err)
    reason_err = engine.check_slot(
        appt.tenant, target_prof, services, start_at, public=public, exclude_appointment_id=appt.pk
    )
    if reason_err:
        raise ConflictError(reason_err, code="slot_unavailable")

    before = _snapshot(appt)
    bundle = engine.ServiceBundle.from_services(services)
    appt.professional = target_prof
    appt.start_at = start_at
    appt.end_at = start_at + bundle.duration
    appt.block_start, appt.block_end = bundle.block_for(start_at)
    appt.reschedule_count += 1
    _save_guarded(appt)
    log_event(
        appt,
        "reschedule",
        actor=actor,
        actor_type=actor_type,
        from_status=appt.status,
        to_status=appt.status,
        reason=reason,
        data={"before": before, "after": _snapshot(appt)},
    )
    _notify(appt.pk, "rescheduled")
    return appt


def update_notes(appt: Appointment, *, internal_notes: str, actor=None) -> Appointment:
    appt.internal_notes = internal_notes[:2000]
    appt.save(update_fields=["internal_notes", "updated_at"])
    log_event(appt, "notes", actor=actor, data={"internal_notes": True})
    return appt


# ---------------------------------------------------------------- pagamentos
def recompute_payment_status(appt: Appointment, save: bool = True) -> Appointment:
    from apps.finance.models import Payment

    agg = appt.payments.aggregate(
        paid=Sum("amount", filter=Q(status=Payment.Status.CONFIRMED)),
        refunded=Count("id", filter=Q(status=Payment.Status.REFUNDED)),
    ) if appt.pk else {"paid": None, "refunded": 0}
    paid = agg["paid"] or ZERO
    appt.amount_paid = paid
    if paid <= ZERO:
        appt.payment_status = PaymentStatus.REFUNDED if agg["refunded"] else PaymentStatus.PENDING
    elif paid < appt.total:
        appt.payment_status = PaymentStatus.PARTIAL
    else:
        appt.payment_status = PaymentStatus.PAID
    if save:
        appt.save(update_fields=["amount_paid", "payment_status", "updated_at"])
    return appt


@transaction.atomic
def register_payments(appt: Appointment, entries: list[dict], *, actor=None):
    from apps.finance.models import Payment

    appt = _lock(appt)
    if appt.status in (S.CANCELLED, S.NO_SHOW):
        raise BusinessRuleError("Não é possível registrar pagamento para agendamento cancelado ou ausente.")
    if not entries:
        raise BusinessRuleError("Informe ao menos uma forma de pagamento.")
    total_new = sum((Decimal(str(e["amount"])) for e in entries), ZERO)
    if total_new <= ZERO:
        raise BusinessRuleError("Valor inválido.")
    recompute_payment_status(appt, save=False)
    if appt.amount_paid + total_new > appt.total:
        raise BusinessRuleError(
            f"O valor informado ultrapassa o saldo devedor (R$ {appt.balance_due:.2f}).".replace(".", ",")
        )
    now = timezone.now()
    created = [
        Payment.objects.create(
            tenant=appt.tenant,
            appointment=appt,
            method=e["method"],
            amount=Decimal(str(e["amount"])),
            paid_at=e.get("paid_at") or now,
            notes=e.get("notes", "")[:300],
            received_by=actor,
        )
        for e in entries
    ]
    recompute_payment_status(appt)
    log_event(
        appt,
        "payment",
        actor=actor,
        data={"payments": [{"method": p.method, "amount": str(p.amount)} for p in created]},
    )
    return appt, created


@transaction.atomic
def refund_payment(payment, *, actor=None, reason: str = ""):
    from apps.finance.models import Payment

    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.status == Payment.Status.REFUNDED:
        raise BusinessRuleError("Pagamento já estornado.", status_code=409)
    payment.status = Payment.Status.REFUNDED
    payment.refunded_at = timezone.now()
    payment.refunded_by = actor
    payment.refund_reason = reason[:300]
    payment.save()
    if payment.appointment_id:
        appt = _lock(payment.appointment)
        recompute_payment_status(appt)
        log_event(appt, "refund", actor=actor, reason=reason, data={"payment_id": str(payment.pk), "amount": str(payment.amount)})
    return payment


# ---------------------------------------------------------------- sinal (Pix)
@transaction.atomic
def report_deposit(appt: Appointment) -> Appointment:
    """Cliente avisa que pagou o sinal. O horário continua reservado até o estabelecimento conferir."""
    appt = _lock(appt)
    D = Appointment.DepositStatus
    if appt.deposit_status == D.REPORTED:
        return appt
    if appt.deposit_status != D.AWAITING or appt.status != S.PENDING:
        raise BusinessRuleError("Este agendamento não está aguardando sinal.", status_code=409)
    appt.deposit_status = D.REPORTED
    appt.deposit_reported_at = timezone.now()
    appt.save(update_fields=["deposit_status", "deposit_reported_at", "updated_at"])
    log_event(appt, "deposit_reported", actor_type="customer", data={"amount": str(appt.deposit_amount)})
    return appt


@transaction.atomic
def confirm_deposit(appt: Appointment, *, actor=None) -> Appointment:
    """Estabelecimento conferiu o Pix: registra o sinal no financeiro e confirma o horário."""
    from apps.finance.models import Payment

    appt = _lock(appt)
    D = Appointment.DepositStatus
    if appt.deposit_status not in (D.AWAITING, D.REPORTED) or appt.status != S.PENDING:
        raise BusinessRuleError("Este agendamento não está aguardando sinal.", status_code=409)
    Payment.objects.create(
        tenant=appt.tenant, appointment=appt, method="pix", amount=appt.deposit_amount, paid_at=timezone.now(),
        notes="Sinal do agendamento (Pix)", received_by=actor, is_deposit=True,
    )
    previous = appt.status
    appt.deposit_status = D.CONFIRMED
    appt.status = S.CONFIRMED
    recompute_payment_status(appt, save=False)
    appt.save()
    log_event(appt, "deposit_confirmed", actor=actor, from_status=previous, to_status=appt.status,
              data={"amount": str(appt.deposit_amount)})
    _notify(appt.pk, "confirmed")
    return appt


@transaction.atomic
def settle_cancelled_deposit(appt: Appointment, *, refund: bool, actor=None, reason: str = "") -> Appointment:
    """Depois de um cancelamento com sinal pago: devolver (estorna o pagamento) ou reter."""
    from apps.finance.models import Payment

    appt = _lock(appt)
    D = Appointment.DepositStatus
    if appt.deposit_status != D.REFUND_PENDING:
        raise BusinessRuleError("Não há sinal pendente de devolução neste agendamento.", status_code=409)
    if refund:
        for p in appt.payments.filter(is_deposit=True, status=Payment.Status.CONFIRMED):
            refund_payment(p, actor=actor, reason=reason or "Devolução do sinal")
        appt.refresh_from_db()
        appt.deposit_status = D.REFUNDED
    else:
        appt.deposit_status = D.FORFEITED
    appt.save(update_fields=["deposit_status", "updated_at"])
    log_event(appt, "deposit_refunded" if refund else "deposit_kept", actor=actor, reason=reason)
    return appt


def expire_unpaid_deposits() -> int:
    """Cancela reservas cujo sinal não foi pago no prazo (quem avisou que pagou fica para conferência)."""
    now = timezone.now()
    D = Appointment.DepositStatus
    ids = list(Appointment.objects.filter(status=S.PENDING, deposit_status=D.AWAITING, deposit_due_at__lt=now)
               .values_list("pk", flat=True)[:500])
    count = 0
    for pk in ids:
        appt = Appointment.objects.get(pk=pk)
        try:
            transition(appt, "cancel", actor_type="system", reason="Sinal não pago no prazo")
            count += 1
        except BusinessRuleError:
            continue
    return count
