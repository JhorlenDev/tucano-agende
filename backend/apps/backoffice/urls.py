from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("tenants", views.PlatformTenantViewSet, basename="platform-tenants")
router.register("subscriptions", views.PlatformSubscriptionViewSet, basename="platform-subscriptions")
router.register("plans", views.PlatformPlanViewSet, basename="platform-plans")
router.register("invoices", views.PlatformInvoiceViewSet, basename="platform-invoices")
router.register("audit", views.PlatformAuditViewSet, basename="platform-audit")

urlpatterns = [path("dashboard/", views.PlatformDashboardView.as_view())] + router.urls
