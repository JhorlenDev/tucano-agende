"""Permissões por papel, com sobrescritas por vínculo (Membership.permissions)."""

from rest_framework.permissions import BasePermission

from .models import Role

PERMISSIONS = {
    "agenda.view_all": "Ver agendas de todos os profissionais",
    "agenda.manage": "Criar, remarcar e cancelar agendamentos",
    "agenda.operate": "Check-in, iniciar, finalizar e marcar ausência",
    "availability.manage_own": "Configurar a própria disponibilidade",
    "availability.manage_all": "Configurar disponibilidade de todos",
    "customers.view": "Ver clientes",
    "customers.manage": "Cadastrar e editar clientes",
    "services.manage": "Gerenciar serviços",
    "professionals.manage": "Gerenciar profissionais",
    "finance.view": "Ver financeiro do estabelecimento",
    "finance.register_payment": "Registrar pagamentos",
    "finance.manage": "Gerenciar despesas e estornos",
    "finance.discount": "Aplicar descontos e acréscimos",
    "earnings.view_own": "Ver os próprios ganhos e comissões",
    "reports.view": "Ver relatórios",
    "settings.manage": "Configurar estabelecimento e página pública",
    "team.manage": "Gerenciar equipe e permissões",
    "subscription.manage": "Gerenciar assinatura",
}

ROLE_DEFAULTS: dict[str, set[str]] = {
    Role.OWNER: set(PERMISSIONS),
    Role.PROFESSIONAL: {
        "agenda.manage",
        "agenda.operate",
        "availability.manage_own",
        "customers.view",
        "earnings.view_own",
        "finance.register_payment",
    },
    Role.RECEPTIONIST: {
        "agenda.view_all",
        "agenda.manage",
        "agenda.operate",
        "customers.view",
        "customers.manage",
        "finance.register_payment",
    },
}

# Permissões que nunca podem ser concedidas a papéis não-proprietários
OWNER_ONLY = {"team.manage", "subscription.manage"}


def membership_has_perm(membership, code: str) -> bool:
    if membership is None or not membership.is_active:
        return False
    if membership.role == Role.OWNER:
        return True
    if code in OWNER_ONLY:
        return False
    overrides = membership.permissions or {}
    if code in overrides:
        return bool(overrides[code])
    return code in ROLE_DEFAULTS.get(membership.role, set())


def effective_permissions(membership) -> list[str]:
    return sorted(code for code in PERMISSIONS if membership_has_perm(membership, code))


class HasTenantPermission(BasePermission):
    """Uso: permission_classes = [HasTenantPermission.require("services.manage")]."""

    required: str | None = None
    message = "Você não tem permissão para esta ação."

    @classmethod
    def require(cls, code: str):
        return type(f"Require_{code.replace('.', '_')}", (cls,), {"required": code})

    def has_permission(self, request, view):
        membership = getattr(request, "membership", None)
        if membership is None:
            return False
        return self.required is None or membership.has_perm(self.required)
