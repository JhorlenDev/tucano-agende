from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("team", views.TeamViewSet, basename="team")

urlpatterns = [
    path("tenants/onboarding/", views.OnboardingView.as_view()),
    path("tenants/slug-availability/", views.SlugAvailabilityView.as_view()),
    path("tenants/current/", views.CurrentTenantView.as_view()),
    path("tenants/current/booking-settings/", views.BookingSettingsView.as_view()),
    path("tenants/current/business-hours/", views.BusinessHoursView.as_view()),
    path("tenants/current/export/", views.DataExportView.as_view()),
    path("tenants/permissions/", views.PermissionCatalogView.as_view()),
] + router.urls
