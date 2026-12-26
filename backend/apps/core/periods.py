from datetime import date, datetime, time, timedelta

from rest_framework.exceptions import ValidationError

from apps.scheduling.engine import local_today, tenant_tz


def parse_period(request, default_days: int = 30, max_days: int = 400):
    """Lê date_from/date_to (YYYY-MM-DD) e devolve (dia_ini, dia_fim, dt_ini, dt_fim_exclusivo) no fuso do tenant."""
    tenant = request.tenant
    p = request.query_params
    try:
        end = date.fromisoformat(p["date_to"]) if p.get("date_to") else local_today(tenant)
        start = date.fromisoformat(p["date_from"]) if p.get("date_from") else end - timedelta(days=default_days - 1)
    except ValueError:
        raise ValidationError({"date_from": "Datas inválidas. Use AAAA-MM-DD."})
    if start > end:
        raise ValidationError({"date_from": "A data inicial deve ser anterior à final."})
    if (end - start).days > max_days:
        raise ValidationError({"date_from": f"Período máximo de {max_days} dias."})
    tz = tenant_tz(tenant)
    return start, end, datetime.combine(start, time.min, tzinfo=tz), datetime.combine(end + timedelta(days=1), time.min, tzinfo=tz)
