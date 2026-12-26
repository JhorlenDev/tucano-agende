from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.response import Response

from apps.audit.services import audit
from apps.core.views import TenantAPIView, TenantContextMixin
from apps.subscriptions.services import has_feature

from .models import Notification
from .providers import get_provider
from .serializers import NotificationSerializer, NotificationSettingsSerializer
from .services import get_settings


class NotificationSettingsView(TenantAPIView):
    required_perms = {"read": "settings.manage", "write": "settings.manage"}

    @extend_schema(summary="Configurações de notificação", responses=NotificationSettingsSerializer)
    def get(self, request):
        data = NotificationSettingsSerializer(get_settings(request.tenant)).data
        data["plan_enabled"] = has_feature(request.tenant, "notifications")
        data["provider"] = get_provider().name
        return Response(data)

    @extend_schema(summary="Atualiza notificações", request=NotificationSettingsSerializer, responses=OpenApiTypes.OBJECT)
    def patch(self, request):
        s = NotificationSettingsSerializer(get_settings(request.tenant), data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        audit("notifications.settings", request=request)
        return self.get(request)


class NotificationViewSet(TenantContextMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    required_perms = {"read": "settings.manage"}
    filterset_fields = ["status", "event"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        return Notification.objects.filter(tenant=self.request.tenant)
