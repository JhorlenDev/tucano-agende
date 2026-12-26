from django.contrib import admin

from .models import Notification, NotificationSettings


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["created_at", "tenant", "event", "status", "provider", "attempts"]
    list_filter = ["status", "event", "provider"]


admin.site.register(NotificationSettings)
