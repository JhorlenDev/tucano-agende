from django.urls import path

from . import views

urlpatterns = [
    path("subscriptions/current/", views.CurrentSubscriptionView.as_view()),
    path("plans/", views.PublicPlansView.as_view()),
]
