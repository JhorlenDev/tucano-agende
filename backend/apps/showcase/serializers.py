from rest_framework import serializers

from apps.core.serializers import TenantModelSerializer, TenantRelatedField
from apps.core.validators import validate_image_upload
from apps.professionals.models import Professional

from .models import PortfolioPhoto, Review


class PortfolioPhotoSerializer(TenantModelSerializer):
    image = serializers.ImageField(validators=[validate_image_upload])  # obrigatória: não pode ser "limpa"
    professional = TenantRelatedField(queryset=Professional.objects.all(), required=False, allow_null=True)
    professional_name = serializers.CharField(source="professional.public_name", read_only=True, default=None)

    class Meta:
        model = PortfolioPhoto
        fields = ["id", "image", "caption", "professional", "professional_name", "sort_order", "created_at"]
        read_only_fields = ["id", "created_at"]


class ReviewSerializer(TenantModelSerializer):
    customer_name = serializers.CharField(source="appointment.customer.name", read_only=True)
    appointment_code = serializers.CharField(source="appointment.code", read_only=True)
    professional_name = serializers.CharField(source="appointment.professional.public_name", read_only=True)
    services = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            "id", "rating", "comment", "is_published", "customer_name", "appointment_code", "professional_name",
            "services", "created_at",
        ]
        read_only_fields = [f for f in fields if f != "is_published"]

    def get_services(self, obj) -> list[str]:
        return [i.name for i in obj.appointment.items.all()]


class PublicReviewInput(serializers.Serializer):
    token = serializers.CharField(required=False, allow_blank=True, max_length=100)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=20)
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, max_length=600)
