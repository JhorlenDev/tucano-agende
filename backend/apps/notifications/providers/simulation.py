import logging
import uuid

from apps.core.utils import mask_phone

from .base import NotificationProvider, SendResult

logger = logging.getLogger("tucano.notifications.simulation")


class SimulationProvider(NotificationProvider):
    """Provedor de DESENVOLVIMENTO. Não envia nada: apenas registra que o envio seria feito."""

    name = "simulation"

    def send(self, *, channel, recipient, message):
        logger.info("[SIMULAÇÃO — nada foi enviado] canal=%s destino=%s tamanho=%s", channel, mask_phone(recipient), len(message))
        return SendResult(provider_message_id=f"sim-{uuid.uuid4().hex[:12]}")
