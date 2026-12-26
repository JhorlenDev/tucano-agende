"""Resolução do estabelecimento ativo a partir do usuário autenticado.

O tenant NUNCA é aceito diretamente do frontend: o cabeçalho opcional `X-Tenant`
(slug ou UUID) apenas escolhe entre os vínculos que o usuário já possui.
"""

import uuid

from django.db.models import Q
from rest_framework.exceptions import PermissionDenied


def resolve_membership(request):
    from apps.tenants.models import Membership

    user = request.user
    if not user or not user.is_authenticated:
        return None
    qs = (
        Membership.objects.select_related("tenant", "tenant__subscription", "tenant__subscription__plan")
        .filter(user=user, is_active=True, tenant__is_active=True)
        .order_by("created_at")
    )
    requested = (request.headers.get("X-Tenant") or "").strip()
    if requested:
        cond = Q(tenant__slug=requested)
        try:
            cond |= Q(tenant__id=uuid.UUID(requested))
        except ValueError:
            pass
        membership = qs.filter(cond).first()
        if membership is None:
            raise PermissionDenied("Você não tem acesso a este estabelecimento.")
        return membership
    return qs.first()


def attach_tenant(request):
    if getattr(request, "_tenant_resolved", False):
        return request.membership
    membership = resolve_membership(request)
    request.membership = membership
    request.tenant = membership.tenant if membership else None
    request._tenant_resolved = True
    return membership
