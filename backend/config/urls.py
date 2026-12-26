from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import SimpleRouter

from apps.appointments.urls import public_urlpatterns
from apps.core.health import HealthView
from apps.customers.views import CustomerViewSet
from apps.professionals.views import ProfessionalViewSet
from apps.scheduling.views import HolidayViewSet, PanelAvailabilityView, TimeOffViewSet, WorkingHoursView
from apps.services.views import ServiceCategoryViewSet, ServiceViewSet
from apps.showcase.urls import public_urlpatterns as showcase_public_urlpatterns

admin.site.site_header = "Tucano Agende — Administração técnica"
admin.site.site_title = "Tucano Agende"

router = SimpleRouter()
router.register("professionals", ProfessionalViewSet, basename="professionals")
router.register("services", ServiceViewSet, basename="services")
router.register("service-categories", ServiceCategoryViewSet, basename="service-categories")
router.register("customers", CustomerViewSet, basename="customers")
router.register("availability/time-offs", TimeOffViewSet, basename="time-offs")
router.register("availability/holidays", HolidayViewSet, basename="holidays")

api_v1 = [
    path("health/", HealthView.as_view()),
    path("auth/", include("apps.accounts.urls")),
    path("public/", include(public_urlpatterns)),
    path("public/", include(showcase_public_urlpatterns)),
    path("platform/", include("apps.backoffice.urls")),
    path("availability/", PanelAvailabilityView.as_view()),
    path("availability/working-hours/<uuid:professional_id>/", WorkingHoursView.as_view()),
    path("", include("apps.tenants.urls")),
    path("", include("apps.appointments.urls")),
    path("", include("apps.finance.urls")),
    path("", include("apps.reports.urls")),
    path("", include("apps.subscriptions.urls")),
    path("", include("apps.notifications.urls")),
    path("", include("apps.audit.urls")),
    path("", include("apps.showcase.urls")),
    path("", include(router.urls)),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
