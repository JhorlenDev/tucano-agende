"""Máquina de estados do atendimento. Toda transição passa por aqui."""

from apps.core.exceptions import BusinessRuleError

from .models import AppointmentStatus as S

TRANSITIONS: dict[str, dict[str, str]] = {
    "confirm": {S.PENDING: S.CONFIRMED},
    "check_in": {S.CONFIRMED: S.WAITING},
    "start": {S.CONFIRMED: S.IN_PROGRESS, S.WAITING: S.IN_PROGRESS},
    "finish": {S.IN_PROGRESS: S.COMPLETED},
    "no_show": {S.CONFIRMED: S.NO_SHOW, S.WAITING: S.NO_SHOW, S.PENDING: S.NO_SHOW},
    "cancel": {S.PENDING: S.CANCELLED, S.CONFIRMED: S.CANCELLED, S.WAITING: S.CANCELLED},
}

RESCHEDULABLE = {S.PENDING, S.CONFIRMED}
EDITABLE = {S.PENDING, S.CONFIRMED, S.WAITING}

ACTION_LABELS = {
    "confirm": "confirmar",
    "check_in": "registrar chegada",
    "start": "iniciar o atendimento",
    "finish": "finalizar o atendimento",
    "no_show": "marcar ausência",
    "cancel": "cancelar",
}


def next_status(current: str, action: str) -> str:
    target = TRANSITIONS.get(action, {}).get(current)
    if target is None:
        label = S(current).label if current in S.values else current
        raise BusinessRuleError(
            f"Não é possível {ACTION_LABELS.get(action, action)} um agendamento com status '{label}'.",
            code="invalid_transition",
            status_code=409,
        )
    return target


def allowed_actions(current: str) -> list[str]:
    actions = [a for a, mapping in TRANSITIONS.items() if current in mapping]
    if current in RESCHEDULABLE:
        actions.append("reschedule")
    return actions
