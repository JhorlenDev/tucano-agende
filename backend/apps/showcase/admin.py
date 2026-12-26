from django.contrib import admin

from .models import PortfolioPhoto, Review


@admin.register(PortfolioPhoto)
class PortfolioPhotoAdmin(admin.ModelAdmin):
    list_display = ("__str__", "tenant", "professional", "sort_order", "created_at")
    list_filter = ("tenant",)
    raw_id_fields = ("tenant", "professional")


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("__str__", "tenant", "rating", "is_published", "created_at")
    list_filter = ("is_published", "rating", "tenant")
    raw_id_fields = ("tenant", "appointment")
