from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from apps.audit.services import audit
from apps.core.exceptions import BusinessRuleError
from apps.core.views import TenantScopedViewSet
from apps.subscriptions.services import check_professional_limit, has_feature

from .models import Professional
from .serializers import ProfessionalSerializer


class ProfessionalViewSet(TenantScopedViewSet):
    queryset = Professional.objects.prefetch_related("services")
    serializer_class = ProfessionalSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    required_perms = {"write": "professionals.manage"}
    filterset_fields = ["is_active"]
    search_fields = ["name", "display_name", "specialties", "phone", "email"]
    ordering_fields = ["name", "sort_order", "created_at"]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        qs = super().get_queryset()
        q = self.request.query_params.get("service")
        if q:
            qs = qs.filter(services__id=q)
        return qs.distinct()

    def perform_create(self, serializer):
        check_professional_limit(self.request.tenant)
        self._check_commission(serializer.validated_data)
        obj = serializer.save(tenant=self.request.tenant)
        audit("professional.created", request=self.request, entity=obj)

    def perform_update(self, serializer):
        data = serializer.validated_data
        if data.get("is_active") and not serializer.instance.is_active:
            check_professional_limit(self.request.tenant)
        self._check_commission(data)
        obj = serializer.save()
        audit("professional.updated", request=self.request, entity=obj, data={"fields": sorted(data.keys())})

    def _check_commission(self, data):
        if data.get("commission_type", "none") != "none" and not has_feature(self.request.tenant, "commissions"):
            raise BusinessRuleError("Comissões não estão incluídas no seu plano.", code="plan_feature", status_code=403)

    def perform_destroy(self, instance):
        # Profissionais com histórico são apenas inativados, nunca excluídos
        if instance.appointments.exists():
            instance.is_active = False
            instance.save(update_fields=["is_active", "updated_at"])
            audit("professional.deactivated", request=self.request, entity=instance)
            return
        audit("professional.deleted", request=self.request, entity=instance)
        instance.delete()


