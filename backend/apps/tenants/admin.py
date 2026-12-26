from django.contrib import admin

from .models import BookingSettings, BusinessHours, Membership, Tenant


class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0
    raw_id_fields = ["user"]


class BusinessHoursInline(admin.TabularInline):
    model = BusinessHours
    extra = 0


@admin.register(Tenant)
class TenantAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "segment", "operation_mode", "is_active", "created_at"]
    search_fields = ["name", "slug"]
    list_filter = ["segment", "is_active"]
    inlines = [MembershipInline, BusinessHoursInline]


admin.site.register(BookingSettings)
