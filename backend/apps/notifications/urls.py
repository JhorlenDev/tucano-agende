from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("notifications", views.NotificationViewSet, basename="notifications")

urlpatterns = [path("notifications/settings/", views.NotificationSettingsView.as_view())] + router.urls
