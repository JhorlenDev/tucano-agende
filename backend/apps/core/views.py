from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework.views import APIView

from .exceptions import SubscriptionInactiveError
from .tenancy import attach_tenant


class TenantContextMixin:
    """Resolve `request.membership`/`request.tenant` e aplica regras de acesso do tenant.

    Atributos:
      - required_perms: {"read": code|None, "write": code|None, "<action>": code|None}
      - allow_when_inactive: permite escrita mesmo com assinatura suspensa
    """

    required_perms: dict = {}
    allow_when_inactive = False

    def get_required_permission(self, request):
        action = getattr(self, "action", None)
        if action and action in self.required_perms:
            return self.required_perms[action]
        key = "read" if request.method in SAFE_METHODS else "write"
        return self.required_perms.get(key)

    def check_permissions(self, request):
        super().check_permissions(request)  # autenticação
        membership = attach_tenant(request)
        if membership is None:
            raise PermissionDenied("Nenhum estabelecimento vinculado a este usuário.")
        code = self.get_required_permission(request)
        if code and not membership.has_perm(code):
            raise PermissionDenied("Você não tem permissão para esta ação.")
        if request.method not in SAFE_METHODS and not self.allow_when_inactive:
            from apps.subscriptions.services import tenant_can_write

            if not tenant_can_write(membership.tenant):
                raise SubscriptionInactiveError(
                    "Assinatura suspensa ou vencida: o painel está em modo somente leitura."
                )


class TenantAPIView(TenantContextMixin, APIView):
    pass


class TenantScopedViewSet(TenantContextMixin, viewsets.ModelViewSet):
    """ViewSet com isolamento obrigatório por tenant."""

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return super().get_queryset().none()
        return super().get_queryset().filter(tenant=self.request.tenant)

    def perform_create(self, serializer):
        serializer.save(tenant=self.request.tenant)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["tenant"] = getattr(self.request, "tenant", None)
        ctx["membership"] = getattr(self.request, "membership", None)
        return ctx
