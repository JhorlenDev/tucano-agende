from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from apps.audit.services import audit
from apps.core.views import TenantScopedViewSet

from .models import Service, ServiceCategory
from .serializers import ServiceCategorySerializer, ServiceSerializer


class ServiceCategoryViewSet(TenantScopedViewSet):
    queryset = ServiceCategory.objects.all()
    serializer_class = ServiceCategorySerializer
    required_perms = {"write": "services.manage"}
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]


class ServiceViewSet(TenantScopedViewSet):
    queryset = Service.objects.select_related("category").prefetch_related("professionals")
    serializer_class = ServiceSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    required_perms = {"write": "services.manage"}
    filterset_fields = ["is_active", "online_booking", "category"]
    search_fields = ["name", "description", "category__name"]
    ordering_fields = ["name", "price", "duration_minutes", "sort_order"]
    http_method_names = ["get", "post", "patch", "delete"]

    def perform_create(self, serializer):
        obj = serializer.save(tenant=self.request.tenant)
        audit("service.created", request=self.request, entity=obj)

    def perform_update(self, serializer):
        obj = serializer.save()
        audit("service.updated", request=self.request, entity=obj, data={"fields": sorted(serializer.validated_data)})

    def perform_destroy(self, instance):
        from apps.appointments.models import AppointmentItem

        if AppointmentItem.objects.filter(service=instance).exists():
            instance.is_active = False
            instance.save(update_fields=["is_active", "updated_at"])
            audit("service.deactivated", request=self.request, entity=instance)
            return
        audit("service.deleted", request=self.request, entity=instance)
        instance.delete()
