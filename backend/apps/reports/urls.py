from django.urls import path

from . import views

urlpatterns = [
    path("reports/dashboard/", views.DashboardView.as_view()),
    path("reports/", views.ReportCatalogView.as_view()),
    path("reports/<slug:report>/", views.ReportView.as_view()),
]
