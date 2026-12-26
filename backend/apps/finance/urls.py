from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("finance/payments", views.PaymentViewSet, basename="payments")
router.register("finance/expenses", views.ExpenseViewSet, basename="expenses")

urlpatterns = [
    path("finance/summary/", views.FinanceSummaryView.as_view()),
    path("finance/my-earnings/", views.MyEarningsView.as_view()),
] + router.urls
