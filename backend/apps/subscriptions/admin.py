from django.contrib import admin

from .models import Plan, Subscription, SubscriptionInvoice


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ["name", "price_monthly", "max_professionals", "is_active", "is_default"]


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ["tenant", "plan", "status", "trial_ends_at", "current_period_end"]
    list_filter = ["status", "plan"]
    search_fields = ["tenant__name"]


@admin.register(SubscriptionInvoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ["subscription", "reference_month", "amount", "status", "due_date", "paid_at"]
    list_filter = ["status"]
