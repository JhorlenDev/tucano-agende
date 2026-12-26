from django.contrib import admin

from .models import Appointment, AppointmentEvent, AppointmentItem


class ItemInline(admin.TabularInline):
    model = AppointmentItem
    extra = 0


class EventInline(admin.TabularInline):
    model = AppointmentEvent
    extra = 0
    readonly_fields = ["action", "from_status", "to_status", "actor", "actor_type", "reason", "data", "created_at"]
    can_delete = False


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ["code", "tenant", "professional", "customer", "start_at", "status", "payment_status", "total"]
    list_filter = ["status", "payment_status", "tenant"]
    search_fields = ["code", "customer__name"]
    raw_id_fields = ["customer", "professional", "tenant"]
    inlines = [ItemInline, EventInline]
