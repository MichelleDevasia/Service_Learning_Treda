from html import escape
from io import BytesIO

from fastapi import Response
from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, LongTable

from app.api.v1.academic_calendar import campus_time

LABEL = "Join-based attendance. Google Meet participation is not verified."


def export(row, result, fmt):
    buf = BytesIO()
    summary = "Enrolled {total}   |   Present {present}   |   Absent {absent}".format(**result)
    grid = [["Student name", "Student ID", "Registered email", "Attendance", "Joined (IST)"]]
    for r in result["records"]:
        at = r["joined"]
        grid.append([r["name"], r["studentId"], r["email"], r["status"],
                     at.astimezone(campus_time).strftime("%d %b %Y %H:%M:%S") if at else "-"])
    if fmt == "xlsx":
        book = Workbook()
        sheet = book.active
        sheet.title = "Attendance"
        for i, values in enumerate([[row.title], [LABEL], [summary], *grid], 1):
            for j, value in enumerate(values, 1):
                cell = sheet.cell(i, j, value)
                cell.data_type = "s"
        for key, width in zip("ABCDE", (38, 40, 44, 18, 28)):
            sheet.column_dimensions[key].width = width
        sheet.freeze_panes = "A5"
        book.save(buf)
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        styles = getSampleStyleSheet()
        doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=36, rightMargin=36)
        table = LongTable([[Paragraph(escape(s), styles["BodyText"]) for s in line] for line in grid],
            colWidths=[150, 145, 215, 85, 135], repeatRows=1,
            style=[("BACKGROUND", (0, 0), (-1, 0), colors.lightblue),
                   ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.whitesmoke])])
        doc.build([Paragraph(escape(row.title), styles["Title"]), Paragraph(LABEL),
                   Paragraph(summary, styles["Heading3"]), table])
        mime = "application/pdf"
    return Response(buf.getvalue(), media_type=mime, headers={"Cache-Control": "no-store",
        "Content-Disposition": f'attachment; filename="attendance-{row.id}.{fmt}"'})
