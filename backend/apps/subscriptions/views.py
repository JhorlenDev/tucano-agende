from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.views import TenantAPIView

from .models import Plan
from .serializers import InvoiceSerializer, PlanSerializer, SubscriptionSerializer


class CurrentSubscriptionView(TenantAPIView):
    required_perms = {"read": "subscription.manage"}
    allow_when_inactive = True

    @extend_schema(summary="Assinatura do estabelecimento e histórico de cobranças", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        sub = getattr(request.tenant, "subscription", None)
        if sub is None:
            return Response({"subscription": None, "invoices": [], "plans": []})
        return Response({
            "subscription": SubscriptionSerializer(sub).data,
            "invoices": InvoiceSerializer(sub.invoices.all()[:24], many=True).data,
            "plans": PlanSerializer(Plan.objects.filter(is_active=True), many=True).data,
        })


class PublicPlansView(APIView):
    """Planos ativos (para a página institucional). Não expõe dados de clientes."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(summary="Planos disponíveis (público)", responses=PlanSerializer(many=True))
    def get(self, request):
        return Response(PlanSerializer(Plan.objects.filter(is_active=True).order_by("sort_order", "price_monthly"), many=True).data)
