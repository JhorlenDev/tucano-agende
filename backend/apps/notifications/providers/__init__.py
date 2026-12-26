from django.conf import settings

from .base import NotificationProvider, ProviderError, SendResult
from .simulation import SimulationProvider
from .whatsapp_cloud import WhatsAppCloudProvider

PROVIDERS = {
    SimulationProvider.name: SimulationProvider,
    WhatsAppCloudProvider.name: WhatsAppCloudProvider,
}


def get_provider() -> NotificationProvider:
    cls = PROVIDERS.get(settings.NOTIFICATION_PROVIDER, SimulationProvider)
    provider = cls()
    if not provider.is_configured():
        return SimulationProvider()
    return provider


__all__ = ["NotificationProvider", "ProviderError", "SendResult", "get_provider"]
