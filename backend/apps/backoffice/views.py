"""API do painel da plataforma (superadmin Tucano Dev). Todas as alterações são auditadas."""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count
from django.db.models.functions import TruncMonth
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.appointments.models import Appointment
from apps.audit.models import AuditLog
from apps.audit.services import audit
from apps.audit.views import AuditLogSerializer
from apps.core.exceptions import BusinessRuleError
from apps.customers.models import Customer
from apps.subscriptions.models import Plan, Subscription, SubscriptionInvoice
from apps.subscriptions.serializers import InvoiceSerializer, PlanSerializer, SubscriptionSerializer
from apps.subscriptions.services import refresh_status, register_invoice_payment, renew
from apps.tenants.models import Tenant

from .permissions import IsPlatformAdmin


class PlatformMixin:
    permission_classes = [IsPlatformAdmin]


class PlatformDashboardView(PlatformMixin, APIView):
    @extend_schema(summary="Indicadores da plataforma", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        now = timezone.now()
        subs = list(Subscription.objects.select_related("plan", "tenant"))
        status_counts = {s: 0 for s, _ in Subscription.Status.choices}
        mrr = Decimal("0")
        for sub in subs:
            st = sub.compute_status(now)
            status_counts[st] += 1
            if st in (Subscription.Status.ACTIVE, Subscription.Status.PAST_DUE):
                mrr += sub.monthly_price
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        growth = (
            Tenant.objects.filter(created_at__gte=now - timedelta(days=365))
            .annotate(m=TruncMonth("created_at")).values("m").annotate(n=Count("id")).order_by("m")
        )
        cancellations = Subscription.objects.filter(cancelled_at__gte=month_start).count()
        return Response({
            "tenants_total": Tenant.objects.count(),
            "tenants_active": Tenant.objects.filter(is_active=True).count(),
            "trialing": status_counts[Subscription.Status.TRIALING],
            "active": status_counts[Subscription.Status.ACTIVE],
            "past_due": status_counts[Subscription.Status.PAST_DUE],
            "suspended": status_counts[Subscription.Status.SUSPENDED],
            "cancelled": status_counts[Subscription.Status.CANCELLED],
            "mrr": str(mrr.quantize(Decimal("0.01"))),
            "new_this_month": Tenant.objects.filter(created_at__gte=month_start).count(),
            "cancellations_this_month": cancellations,
            "pending_invoices": SubscriptionInvoice.objects.filter(status="pending", due_date__lt=now.date()).count(),
            "growth": [{"month": g["m"].strftime("%Y-%m"), "new": g["n"]} for g in growth],
        })


class PlatformTenantSerializer(serializers.ModelSerializer):
    subscription = SubscriptionSerializer(read_only=True)
    owner_email = serializers.SerializerMethodField()
    professionals = serializers.IntegerField(read_only=True)
    segment_label = serializers.CharField(source="get_segment_display", read_only=True)

    class Meta:
        model = Tenant
        fields = ["id", "name", "slug", "segment", "segment_label", "operation_mode", "phone", "whatsapp", "email",
                  "address_city", "address_state", "is_active", "public_page_enabled", "created_at", "subscription",
                  "owner_email", "professionals"]
        read_only_fields = [f for f in fields if f not in ("is_active", "public_page_enabled")]

    def get_owner_email(self, obj) -> str | None:
        m = next((m for m in obj.memberships.all() if m.role == "owner"), None)
        return m.user.email if m else None


class PlatformTenantViewSet(PlatformMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                            viewsets.GenericViewSet):
    serializer_class = PlatformTenantSerializer
    search_fields = ["name", "slug", "email", "phone"]
    filterset_fields = ["is_active", "segment"]
    ordering_fields = ["created_at", "name"]
    http_method_names = ["get", "patch", "post"]

    def get_queryset(self):
        from django.db.models import IntegerField, OuterRef, Subquery
        from django.db.models.functions import Coalesce

        from apps.professionals.models import Professional

        prof_count = (
            Professional.objects.filter(tenant=OuterRef("pk"), is_active=True)
            .values("tenant").annotate(n=Count("id")).values("n")
        )
        qs = Tenant.objects.select_related("subscription__plan").prefetch_related("memberships__user").annotate(
            professionals=Coalesce(Subquery(prof_count, output_field=IntegerField()), 0)
        ).order_by("-created_at")
        st = self.request.query_params.get("subscription_status")
        if st:
            qs = qs.filter(subscription__status=st)
        return qs

    def perform_update(self, serializer):
        obj = serializer.save()
        audit("platform.tenant_updated", request=self.request, tenant=obj, entity=obj,
              data={k: v for k, v in serializer.validated_data.items()})

    class JustificationSerializer(serializers.Serializer):
        justification = serializers.CharField(min_length=10, max_length=300)

    @extend_schema(summary="Acesso de suporte a dados operacionais (exige justificativa, auditado)",
                   parameters=[OpenApiParameter("justification", str, required=True)], responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["get"])
    def operational(self, request, pk=None):
        tenant = self.get_object()
        s = self.JustificationSerializer(data=request.query_params)
        s.is_valid(raise_exception=True)
        audit("platform.support_access", request=request, tenant=tenant, entity=tenant,
              justification=s.validated_data["justification"])
        appts = Appointment.objects.filter(tenant=tenant)
        return Response({
            "appointments_total": appts.count(),
            "appointments_last_30d": appts.filter(start_at__gte=timezone.now() - timedelta(days=30)).count(),
            "by_status": list(appts.values("status").annotate(n=Count("id")).order_by("status")),
            "customers_total": Customer.objects.filter(tenant=tenant).count(),
        })


class SubscriptionAdminSerializer(SubscriptionSerializer):
    class Meta(SubscriptionSerializer.Meta):
        read_only_fields = ["id", "cancelled_at", "suspended_at"]


class PlatformSubscriptionViewSet(PlatformMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                                  viewsets.GenericViewSet):
    serializer_class = SubscriptionAdminSerializer
    queryset = Subscription.objects.select_related("tenant", "plan").order_by("tenant__name")
    filterset_fields = ["status", "plan"]
    search_fields = ["tenant__name", "tenant__slug"]
    http_method_names = ["get", "patch", "post"]

    def perform_update(self, serializer):
        before = {"plan": str(serializer.instance.plan_id), "status": serializer.instance.status}
        obj = serializer.save()
        audit("platform.subscription_updated", request=self.request, tenant=obj.tenant, entity=obj,
              data={"before": before, "changes": {k: str(v) for k, v in serializer.validated_data.items()}})

    def _act(self, request, name, fn):
        sub = self.get_object()
        reason = (request.data or {}).get("reason", "")
        fn(sub)
        audit(f"platform.subscription_{name}", request=request, tenant=sub.tenant, entity=sub, justification=reason[:300])
        return Response(SubscriptionAdminSerializer(sub).data)

    @extend_schema(summary="Suspender assinatura", request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        def fn(sub):
            sub.status = Subscription.Status.SUSPENDED
            sub.suspended_at = timezone.now()
            sub.save()
        return self._act(request, "suspended", fn)

    @extend_schema(summary="Reativar assinatura (renova por 1 mês)", request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def reactivate(self, request, pk=None):
        return self._act(request, "reactivated", renew)

    @extend_schema(summary="Cancelar assinatura (dados são mantidos)", request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        def fn(sub):
            sub.status = Subscription.Status.CANCELLED
            sub.cancelled_at = timezone.now()
            sub.save()
        return self._act(request, "cancelled", fn)

    @extend_schema(summary="Recalcular status pelas datas", request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def refresh(self, request, pk=None):
        return self._act(request, "refreshed", refresh_status)


class PlatformPlanViewSet(PlatformMixin, viewsets.ModelViewSet):
    serializer_class = PlanSerializer
    queryset = Plan.objects.all()
    pagination_class = None
    http_method_names = ["get", "post", "patch"]

    def perform_create(self, serializer):
        obj = serializer.save()
        if obj.is_default:
            Plan.objects.exclude(pk=obj.pk).update(is_default=False)
        audit("platform.plan_created", request=self.request, entity=obj)

    def perform_update(self, serializer):
        obj = serializer.save()
        if obj.is_default:
            Plan.objects.exclude(pk=obj.pk).update(is_default=False)
        audit("platform.plan_updated", request=self.request, entity=obj,
              data={k: str(v) for k, v in serializer.validated_data.items()})


class InvoiceCreateSerializer(InvoiceSerializer):
    subscription = serializers.PrimaryKeyRelatedField(queryset=Subscription.objects.all())

    class Meta(InvoiceSerializer.Meta):
        pass

    def validate_reference_month(self, value):
        return value.replace(day=1)


class PlatformInvoiceViewSet(PlatformMixin, mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = InvoiceCreateSerializer
    queryset = SubscriptionInvoice.objects.select_related("subscription__tenant").order_by("-due_date")
    filterset_fields = ["status", "subscription"]
    search_fields = ["subscription__tenant__name"]

    def perform_create(self, serializer):
        sub = serializer.validated_data["subscription"]
        if SubscriptionInvoice.objects.filter(subscription=sub, reference_month=serializer.validated_data["reference_month"]).exclude(status="void").exists():
            raise BusinessRuleError("Já existe mensalidade para este mês.", status_code=409)
        obj = serializer.save(registered_by=self.request.user)
        audit("platform.invoice_created", request=self.request, tenant=sub.tenant, entity=obj, data={"amount": str(obj.amount)})

    class PaySerializer(serializers.Serializer):
        payment_method = serializers.CharField(max_length=30, required=False, allow_blank=True)
        notes = serializers.CharField(max_length=300, required=False, allow_blank=True)

    @extend_schema(summary="Registrar pagamento manual da mensalidade (renova a assinatura)", request=PaySerializer, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        invoice = self.get_object()
        s = self.PaySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        invoice = register_invoice_payment(invoice, actor=request.user, method=s.validated_data.get("payment_method", ""),
                                           notes=s.validated_data.get("notes", ""))
        audit("platform.invoice_paid", request=request, tenant=invoice.subscription.tenant, entity=invoice,
              data={"amount": str(invoice.amount)})
        return Response(InvoiceSerializer(invoice).data)

    @extend_schema(summary="Cancelar mensalidade", request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=True, methods=["post"])
    def void(self, request, pk=None):
        invoice = self.get_object()
        if invoice.status == SubscriptionInvoice.Status.PAID:
            raise BusinessRuleError("Mensalidade paga não pode ser cancelada.", status_code=409)
        invoice.status = SubscriptionInvoice.Status.VOID
        invoice.save(update_fields=["status", "updated_at"])
        audit("platform.invoice_void", request=request, tenant=invoice.subscription.tenant, entity=invoice)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_200_OK)


class PlatformAuditViewSet(PlatformMixin, mixins.ListModelMixin, viewsets.GenericViewSet):
    serializer_class = AuditLogSerializer
    queryset = AuditLog.objects.select_related("actor", "tenant")
    filterset_fields = ["action", "tenant"]
    search_fields = ["action", "entity_type", "actor__email", "tenant__name"]
