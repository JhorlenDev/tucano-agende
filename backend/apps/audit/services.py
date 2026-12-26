from django.conf import settings

from .models import AuditLog


def client_ip(request) -> str | None:
    """IP do cliente considerando apenas proxies confiáveis (TRUSTED_PROXY_COUNT).

    Valores à esquerda no X-Forwarded-For são informados pelo cliente e podem ser forjados;
    usamos o endereço adicionado pelo último proxy confiável (mesma regra do throttling do DRF).
    """
    if request is None:
        return None
    proxies = settings.REST_FRAMEWORK.get("NUM_PROXIES") or 0
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if proxies and forwarded:
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        if hops:
            return hops[-min(proxies, len(hops))]
    return request.META.get("REMOTE_ADDR")


def audit(action: str, *, request=None, actor=None, tenant=None, entity=None, data=None, justification=""):
    if actor is None and request is not None and getattr(request, "user", None) and request.user.is_authenticated:
        actor = request.user
    if tenant is None and request is not None:
        tenant = getattr(request, "tenant", None)
    return AuditLog.objects.create(
        tenant=tenant,
        actor=actor,
        action=action,
        entity_type=entity.__class__.__name__ if entity is not None else "",
        entity_id=str(getattr(entity, "pk", "") or ""),
        data=data or {},
        justification=justification,
        ip_address=client_ip(request),
    )
