from collections import defaultdict
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.appointments import services as appt_services
from apps.appointments.models import Appointment
from apps.appointments.models import AppointmentStatus as S
from apps.appointments.selectors import professional_of
from apps.audit.services import audit
from apps.core.periods import parse_period
from apps.core.views import TenantAPIView, TenantContextMixin, TenantScopedViewSet
from apps.scheduling.engine import tenant_tz

from .models import Expense, Payment, PaymentMethod
from .serializers import ExpenseSerializer, PaymentListSerializer, RefundSerializer

ZERO = Decimal("0.00")
REVENUE_STATUSES = [S.PENDING, S.CONFIRMED, S.WAITING, S.IN_PROGRESS, S.COMPLETED]


def _d(v):
    return str((v or ZERO).quantize(Decimal("0.01")))


class PaymentViewSet(TenantContextMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = PaymentListSerializer
    required_perms = {"read": "finance.view", "refund": "finance.manage"}
    filterset_fields = ["method", "status"]
    ordering_fields = ["paid_at", "amount"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Payment.objects.none()
        qs = Payment.objects.filter(tenant=self.request.tenant).select_related(
            "appointment__customer", "appointment__professional", "received_by"
        )
        if self.request.query_params.get("date_from") or self.request.query_params.get("date_to"):
            _s, _e, start, end = parse_period(self.request)
            qs = qs.filter(paid_at__gte=start, paid_at__lt=end)
        return qs

    @extend_schema(summary="Estornar pagamento", request=RefundSerializer, responses=PaymentListSerializer)
    @action(detail=True, methods=["post"])
    def refund(self, request, pk=None):
        payment = self.get_object()
        s = RefundSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        payment = appt_services.refund_payment(payment, actor=request.user, reason=s.validated_data["reason"])
        audit("finance.refund", request=request, entity=payment, data={"amount": str(payment.amount)})
        return Response(PaymentListSerializer(payment).data)


class ExpenseViewSet(TenantScopedViewSet):
    queryset = Expense.objects.all()
    serializer_class = ExpenseSerializer
    required_perms = {"read": "finance.view", "write": "finance.manage"}
    filterset_fields = ["category", "is_paid"]
    search_fields = ["description", "notes"]
    ordering_fields = ["date", "amount"]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("date_from") or p.get("date_to"):
            start, end, _a, _b = parse_period(self.request)
            qs = qs.filter(date__gte=start, date__lte=end)
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(tenant=self.request.tenant, created_by=self.request.user)
        audit("finance.expense_created", request=self.request, entity=obj, data={"amount": str(obj.amount)})

    def perform_destroy(self, instance):
        audit("finance.expense_deleted", request=self.request, entity=instance, data={"amount": str(instance.amount)})
        instance.delete()


def finance_summary(tenant, start_day, end_day, start, end, professional=None) -> dict:
    appts = Appointment.objects.filter(tenant=tenant, start_at__gte=start, start_at__lt=end)
    pays = Payment.objects.filter(tenant=tenant, paid_at__gte=start, paid_at__lt=end, status=Payment.Status.CONFIRMED)
    if professional is not None:
        appts = appts.filter(professional=professional)
        pays = pays.filter(appointment__professional=professional)

    a = appts.aggregate(
        expected=Sum("total", filter=Q(status__in=REVENUE_STATUSES)),
        discounts=Sum("discount", filter=Q(status=S.COMPLETED)),
        surcharges=Sum("surcharge", filter=Q(status=S.COMPLETED)),
        commissions=Sum("commission_amount", filter=Q(status=S.COMPLETED)),
        completed=Count("id", filter=Q(status=S.COMPLETED)),
    )
    pending_qs = appts.filter(status=S.COMPLETED, payment_status__in=["pending", "partial"])
    pending = sum((x.total - x.amount_paid for x in pending_qs.only("total", "amount_paid")), ZERO)
    received = pays.aggregate(v=Sum("amount"))["v"] or ZERO
    by_method = {m: ZERO for m, _ in PaymentMethod.choices}
    for row in pays.values("method").annotate(v=Sum("amount")):
        by_method[row["method"]] = row["v"]

    expenses_total = ZERO
    flow: dict[str, dict] = defaultdict(lambda: {"in": ZERO, "out": ZERO})
    tz = tenant_tz(tenant)
    for row in pays.annotate(day=TruncDate("paid_at", tzinfo=tz)).values("day").annotate(v=Sum("amount")):
        flow[row["day"].isoformat()]["in"] += row["v"]
    if professional is None:
        exp = Expense.objects.filter(tenant=tenant, date__gte=start_day, date__lte=end_day)
        expenses_total = exp.aggregate(v=Sum("amount"))["v"] or ZERO
        for row in exp.values("date").annotate(v=Sum("amount")):
            flow[row["date"].isoformat()]["out"] += row["v"]

    return {
        "period": {"from": start_day.isoformat(), "to": end_day.isoformat()},
        "expected_revenue": _d(a["expected"]),
        "received_revenue": _d(received),
        "pending_payments": _d(pending),
        "discounts": _d(a["discounts"]),
        "surcharges": _d(a["surcharges"]),
        "commissions": _d(a["commissions"]),
        "expenses": _d(expenses_total),
        "net": _d(received - expenses_total - (a["commissions"] or ZERO)) if professional is None else None,
        "completed_appointments": a["completed"],
        "by_method": [{"method": m, "label": PaymentMethod(m).label, "amount": _d(v)} for m, v in by_method.items()],
        "cash_flow": [
            {"date": k, "in": _d(v["in"]), "out": _d(v["out"]), "balance": _d(v["in"] - v["out"])}
            for k, v in sorted(flow.items())
        ],
    }


class FinanceSummaryView(TenantAPIView):
    required_perms = {"read": "finance.view"}

    @extend_schema(summary="Resumo financeiro do período", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        s, e, start, end = parse_period(request)
        return Response(finance_summary(request.tenant, s, e, start, end))


class MyEarningsView(TenantAPIView):
    required_perms = {"read": "earnings.view_own"}

    @extend_schema(summary="Ganhos e comissões do profissional logado", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        prof = professional_of(request.membership)
        if prof is None:
            raise PermissionDenied("Seu usuário não está vinculado a um profissional.")
        s, e, start, end = parse_period(request)
        data = finance_summary(request.tenant, s, e, start, end, professional=prof)
        data["professional"] = prof.public_name
        return Response(data)
