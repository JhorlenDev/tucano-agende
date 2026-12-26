from .models import AuditLog


def client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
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
