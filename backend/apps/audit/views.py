from rest_framework import mixins, serializers, viewsets

from apps.core.views import TenantContextMixin

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True, default=None)
    actor_email = serializers.CharField(source="actor.email", read_only=True, default=None)
    tenant_name = serializers.CharField(source="tenant.name", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "action", "entity_type", "entity_id", "justification", "data", "actor_name", "actor_email",
                  "tenant_name", "ip_address", "created_at"]


class TenantAuditViewSet(TenantContextMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = AuditLogSerializer
    required_perms = {"read": "team.manage"}
    filterset_fields = ["action"]
    search_fields = ["action", "entity_type"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return AuditLog.objects.none()
        return AuditLog.objects.filter(tenant=self.request.tenant).select_related("actor", "tenant")
