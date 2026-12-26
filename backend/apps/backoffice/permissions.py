from rest_framework.permissions import BasePermission


class IsPlatformAdmin(BasePermission):
    message = "Acesso restrito à equipe Tucano Dev."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_platform_admin)
