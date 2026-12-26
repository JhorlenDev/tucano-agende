import csv
import io

from django.http import HttpResponse
from django.utils import timezone


def to_csv(report: dict, filename: str) -> HttpResponse:
    buf = io.StringIO()
    buf.write("\ufeff")  # BOM para Excel
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(report["columns"])
    for row in report["rows"]:
        writer.writerow(row)
    response = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}.csv"'
    return response


def to_pdf(report: dict, filename: str, tenant_name: str, period: str) -> HttpResponse:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buf = io.BytesIO()
    wide = len(report["columns"]) > 4
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4) if wide else A4, leftMargin=14 * mm, rightMargin=14 * mm,
                            topMargin=14 * mm, bottomMargin=14 * mm, title=report["title"])
    styles = getSampleStyleSheet()
    story = [
        Paragraph(f"<b>{report['title']}</b>", styles["Title"]),
        Paragraph(f"{tenant_name} · {period}", styles["Normal"]),
        Paragraph(f"Gerado em {timezone.localtime():%d/%m/%Y %H:%M} · Tucano Agende", styles["Italic"]),
        Spacer(1, 6 * mm),
    ]
    data = [report["columns"]] + [[str(c) for c in r] for r in report["rows"]] if report["rows"] else [report["columns"], ["Sem dados no período"] + [""] * (len(report["columns"]) - 1)]
    table = Table(data, repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#047857")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f4f5")]),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#d4d4d8")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(table)
    doc.build(story)
    response = HttpResponse(buf.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}.pdf"'
    return response
