from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("portfolio", views.PortfolioPhotoViewSet, basename="portfolio")
router.register("reviews", views.ReviewViewSet, basename="reviews")

public_urlpatterns = [
    path("<slug:slug>/portfolio/", views.PublicPortfolioView.as_view()),
    path("<slug:slug>/reviews/", views.PublicReviewsView.as_view()),
    path("<slug:slug>/appointments/<str:code>/review/", views.PublicReviewCreateView.as_view()),
]

urlpatterns = router.urls
