from rest_framework import serializers

from apps.core.utils import mask_phone

from .models import Notification, NotificationSettings


class NotificationSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationSettings
        fields = [
            "enabled", "reminder_offsets_minutes", "notify_professional_new_booking", "send_confirmation",
            "send_cancellation", "send_reschedule",
        ]

    def validate_reminder_offsets_minutes(self, value):
        if not isinstance(value, list) or len(value) > 4:
            raise serializers.ValidationError("Informe até 4 lembretes.")
        out = sorted({int(v) for v in value}, reverse=True)
        if any(v < 15 or v > 60 * 24 * 7 for v in out):
            raise serializers.ValidationError("Cada lembrete deve estar entre 15 minutos e 7 dias antes.")
        return out


class NotificationSerializer(serializers.ModelSerializer):
    recipient = serializers.SerializerMethodField()
    event_label = serializers.CharField(source="get_event_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "event", "event_label", "channel", "recipient", "status", "status_label", "provider",
                  "attempts", "last_error", "sent_at", "created_at", "message"]

    def get_recipient(self, obj) -> str:
        return mask_phone(obj.recipient)
