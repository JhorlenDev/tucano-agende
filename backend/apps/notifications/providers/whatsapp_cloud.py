"""WhatsApp Business Cloud API (oficial da Meta).

Só é usado quando WHATSAPP_CLOUD_TOKEN e WHATSAPP_CLOUD_PHONE_NUMBER_ID estão configurados.
Observação: mensagens iniciadas pela empresa fora da janela de 24h exigem *templates* aprovados
pela Meta; a troca de `type: text` por `type: template` deve acompanhar a aprovação dos modelos.
"""

import json
import urllib.error
import urllib.request

from django.conf import settings

from apps.core.utils import normalize_phone

from .base import NotificationProvider, ProviderError, SendResult


class WhatsAppCloudProvider(NotificationProvider):
    name = "whatsapp_cloud"

    def is_configured(self) -> bool:
        return bool(settings.WHATSAPP_CLOUD_TOKEN and settings.WHATSAPP_CLOUD_PHONE_NUMBER_ID)

    def send(self, *, channel, recipient, message):
        if channel != "whatsapp":
            raise ProviderError("Canal não suportado por este provedor.", retryable=False)
        url = (
            f"https://graph.facebook.com/{settings.WHATSAPP_CLOUD_API_VERSION}/"
            f"{settings.WHATSAPP_CLOUD_PHONE_NUMBER_ID}/messages"
        )
        payload = {
            "messaging_product": "whatsapp",
            "to": normalize_phone(recipient),
            "type": "text",
            "text": {"body": message[:4096]},
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode(),
            headers={"Authorization": f"Bearer {settings.WHATSAPP_CLOUD_TOKEN}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                body = json.loads(resp.read().decode() or "{}")
        except urllib.error.HTTPError as exc:
            retryable = exc.code >= 500 or exc.code == 429
            raise ProviderError(f"HTTP {exc.code}", retryable=retryable)
        except urllib.error.URLError as exc:
            raise ProviderError(f"Falha de rede: {exc.reason}")
        messages = body.get("messages") or [{}]
        return SendResult(provider_message_id=messages[0].get("id", ""))
