from django.db.models import Avg, Count
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.appointments.models import AppointmentStatus
from apps.appointments.public_views import PublicBase, _abs, _find_public_appointment, get_public_tenant
from apps.audit.services import audit
from apps.core.exceptions import BusinessRuleError
from apps.core.views import TenantScopedViewSet

from .models import PortfolioPhoto, Review
from .serializers import PortfolioPhotoSerializer, PublicReviewInput, ReviewSerializer

MAX_PORTFOLIO_PHOTOS = 30
PUBLIC_REVIEWS_LIMIT = 30


def rating_summary(tenant) -> dict:
    agg = Review.objects.filter(tenant=tenant, is_published=True).aggregate(avg=Avg("rating"), count=Count("id"))
    return {"average": round(float(agg["avg"]), 1) if agg["avg"] else None, "count": agg["count"]}


def short_name(full: str) -> str:
    """Primeiro nome + inicial do sobrenome (não expõe o nome completo do cliente)."""
    parts = (full or "").split()
    if not parts:
        return "Cliente"
    return f"{parts[0]} {parts[-1][0]}." if len(parts) > 1 else parts[0]


# ---------------------------------------------------------------- painel


class PortfolioPhotoViewSet(TenantScopedViewSet):
    queryset = PortfolioPhoto.objects.select_related("professional")
    serializer_class = PortfolioPhotoSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    required_perms = {"write": "settings.manage"}
    pagination_class = None
    http_method_names = ["get", "post", "patch", "delete"]

    def perform_create(self, serializer):
        if PortfolioPhoto.objects.filter(tenant=self.request.tenant).count() >= MAX_PORTFOLIO_PHOTOS:
            raise BusinessRuleError(f"O portfólio aceita até {MAX_PORTFOLIO_PHOTOS} fotos. Remova alguma para enviar outra.")
        obj = serializer.save(tenant=self.request.tenant)
        audit("portfolio.photo_added", request=self.request, entity=obj)

    def perform_destroy(self, instance):
        audit("portfolio.photo_removed", request=self.request, entity=instance)
        instance.image.delete(save=False)
        instance.delete()


class ReviewViewSet(TenantScopedViewSet):
    queryset = Review.objects.select_related("appointment__customer", "appointment__professional").prefetch_related(
        "appointment__items"
    )
    serializer_class = ReviewSerializer
    required_perms = {"write": "settings.manage"}
    filterset_fields = ["is_published", "rating"]
    http_method_names = ["get", "patch"]

    def perform_update(self, serializer):
        obj = serializer.save()
        audit("review.moderated", request=self.request, entity=obj, data={"is_published": obj.is_published})


# ---------------------------------------------------------------- página pública


class PublicPortfolioView(PublicBase):
    @extend_schema(summary="Portfólio de fotos do estabelecimento", responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        t = get_public_tenant(slug)
        photos = PortfolioPhoto.objects.filter(tenant=t).select_related("professional")[:MAX_PORTFOLIO_PHOTOS]
        return Response([
            {
                "id": str(p.pk),
                "image": _abs(request, p.image),
                "caption": p.caption,
                "professional": p.professional.public_name if p.professional else None,
            }
            for p in photos
        ])


class PublicReviewsView(PublicBase):
    @extend_schema(summary="Avaliações publicadas do estabelecimento", responses=OpenApiTypes.OBJECT)
    def get(self, request, slug):
        t = get_public_tenant(slug)
        qs = (
            Review.objects.filter(tenant=t, is_published=True)
            .select_related("appointment__customer", "appointment__professional")
            .prefetch_related("appointment__items")[:PUBLIC_REVIEWS_LIMIT]
        )
        dist = dict(
            Review.objects.filter(tenant=t, is_published=True).values_list("rating").annotate(n=Count("id"))
        )
        return Response({
            **rating_summary(t),
            "distribution": {str(k): dist.get(k, 0) for k in range(5, 0, -1)},
            "results": [
                {
                    "id": str(r.pk),
                    "rating": r.rating,
                    "comment": r.comment,
                    "author": short_name(r.appointment.customer.name),
                    "professional": r.appointment.professional.public_name,
                    "services": [i.name for i in r.appointment.items.all()],
                    "created_at": r.created_at.isoformat(),
                }
                for r in qs
            ],
        })


class PublicReviewCreateView(PublicBase):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_lookup"

    @extend_schema(summary="Cliente avalia um atendimento finalizado", request=PublicReviewInput, responses=OpenApiTypes.OBJECT)
    def post(self, request, slug, code):
        t = get_public_tenant(slug)
        s = PublicReviewInput(data=request.data)
        s.is_valid(raise_exception=True)
        appt = _find_public_appointment(t, code, s.validated_data)
        if appt.status != AppointmentStatus.COMPLETED:
            raise BusinessRuleError("Só é possível avaliar depois que o atendimento for finalizado.")
        if Review.objects.filter(appointment=appt).exists():
            raise BusinessRuleError("Este atendimento já foi avaliado. Obrigado!")
        review = Review.objects.create(
            tenant=t, appointment=appt, rating=s.validated_data["rating"], comment=s.validated_data.get("comment", "").strip()
        )
        return Response({"rating": review.rating, "comment": review.comment}, status=status.HTTP_201_CREATED)
