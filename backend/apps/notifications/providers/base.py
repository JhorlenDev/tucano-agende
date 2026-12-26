from dataclasses import dataclass


class ProviderError(Exception):
    def __init__(self, message: str, retryable: bool = True):
        super().__init__(message)
        self.retryable = retryable


@dataclass
class SendResult:
    provider_message_id: str = ""


class NotificationProvider:
    name = "base"

    def is_configured(self) -> bool:
        return True

    def send(self, *, channel: str, recipient: str, message: str) -> SendResult:  # pragma: no cover
        raise NotImplementedError
