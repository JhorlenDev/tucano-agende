from celery import shared_task

from . import services


@shared_task
def expire_unpaid_deposits() -> int:
    """Roda a cada minuto: libera horários cujo sinal não foi pago no prazo."""
    return services.expire_unpaid_deposits()
