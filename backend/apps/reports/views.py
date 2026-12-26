from datetime import datetime, time, timedelta

from django.db.models import Count, Q, Sum
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.appointments.models import AppointmentStatus as S
from apps.appointments.selectors import visible_appointments
from apps.appointments.serializers import AppointmentListSerializer
from apps.core.periods import parse_period
from apps.core.views import TenantAPIView
from apps.finance.models import Payment
from apps.scheduling.engine import local_today, tenant_tz
from apps.subscriptions.services import has_feature, require_feature

from .exporters import to_csv, to_pdf
from .queries import REPORTS


class DashboardView(TenantAPIView):
    @extend_schema(summary="Indicadores do dia", parameters=[OpenApiParameter("date", str)], responses=OpenApiTypes.OBJECT)
    def get(self, request):
        tz = tenant_tz(request.tenant)
        day = datetime.fromisoformat(request.query_params["date"]).date() if request.query_params.get("date") else local_today(request.tenant)
        start = datetime.combine(day, time.min, tzinfo=tz)
        end = start + timedelta(days=1)
        qs = visible_appointments(request).filter(start_at__gte=start, start_at__lt=end)
        counts = qs.aggregate(
            all=Count("id", filter=~Q(status=S.CANCELLED)),
            pending=Count("id", filter=Q(status=S.PENDING)),
            confirmed=Count("id", filter=Q(status=S.CONFIRMED)),
            waiting=Count("id", filter=Q(status=S.WAITING)),
            in_progress=Count("id", filter=Q(status=S.IN_PROGRESS)),
            completed=Count("id", filter=Q(status=S.COMPLETED)),
            no_show=Count("id", filter=Q(status=S.NO_SHOW)),
            cancelled=Count("id", filter=Q(status=S.CANCELLED)),
            expected=Sum("total", filter=~Q(status__in=[S.CANCELLED, S.NO_SHOW])),
        )
        can_finance = request.membership.has_perm("finance.view") or request.membership.has_perm("earnings.view_own")
        received = None
        if can_finance:
            pays = Payment.objects.filter(
                tenant=request.tenant, status=Payment.Status.CONFIRMED, paid_at__gte=start, paid_at__lt=end,
                appointment__in=visible_appointments(request),
            )
            received = str(pays.aggregate(v=Sum("amount"))["v"] or "0.00")
        upcoming = (
            visible_appointments(request)
            .filter(start_at__gte=start, start_at__lt=end, status__in=[S.CONFIRMED, S.PENDING, S.WAITING, S.IN_PROGRESS])
            .select_related("customer", "professional").prefetch_related("items").order_by("start_at")
        )
        now_items = [a for a in upcoming if a.status == S.IN_PROGRESS]
        nxt = next((a for a in upcoming if a.status != S.IN_PROGRESS), None)
        return Response({
            "date": day.isoformat(),
            "counts": {("total" if k == "all" else k): v for k, v in counts.items() if k != "expected"},
            "expected_revenue": str(counts["expected"] or "0.00") if can_finance else None,
            "received_revenue": received,
            "next_appointment": AppointmentListSerializer(nxt).data if nxt else None,
            "in_progress": AppointmentListSerializer(now_items, many=True).data,
        })


class ReportView(TenantAPIView):
    required_perms = {"read": "reports.view"}

    @extend_schema(
        summary="Relatório (JSON, CSV ou PDF)",
        parameters=[
            OpenApiParameter("date_from", str), OpenApiParameter("date_to", str),
            OpenApiParameter("professional", str), OpenApiParameter("export", str, enum=["csv", "pdf"]),
        ], responses=OpenApiTypes.OBJECT)
    def get(self, request, report):
        if report not in REPORTS:
            raise NotFound("Relatório inexistente.")
        require_feature(request.tenant, "reports", "relatórios")
        fn, needs_finance = REPORTS[report]
        if needs_finance and not request.membership.has_perm("finance.view"):
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Este relatório exige acesso ao financeiro.")
        if report == "commissions":
            require_feature(request.tenant, "commissions", "comissões")
        s, e, start, end = parse_period(request)
        ctx = {"tenant": request.tenant, "start": start, "end": end, "start_day": s, "end_day": e,
               "professional": request.query_params.get("professional") or None}
        data = fn(ctx)
        period = f"{s:%d/%m/%Y} a {e:%d/%m/%Y}"
        export = request.query_params.get("export")
        if export:
            require_feature(request.tenant, "exports", "exportação")
            filename = f"{report}-{s.isoformat()}-{e.isoformat()}"
            if export == "csv":
                return to_csv(data, filename)
            if export == "pdf":
                return to_pdf(data, filename, request.tenant.name, period)
        return Response({**data, "period": period, "report": report})


class ReportCatalogView(TenantAPIView):
    @extend_schema(summary="Relatórios disponíveis", operation_id="reports_catalog", responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response({
            "enabled": has_feature(request.tenant, "reports"),
            "exports": has_feature(request.tenant, "exports"),
            "reports": [{"key": k, "finance": f} for k, (_fn, f) in REPORTS.items()],
        })
