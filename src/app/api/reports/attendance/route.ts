import { db, schema } from "@/db";
import {
  buildAttendanceWorkbook,
  reportFileName,
} from "@/features/reports/excel";
import { reportLabels } from "@/features/reports/labels";
import { periodSchema } from "@/features/reports/period";
import { getAttendanceReport } from "@/features/reports/queries";
import { type Locale, routing } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/session";

/** Скачать отчёт по посещаемости: /api/reports/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD&locale=ru. Только админ. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN")
    return Response.json({ error: "forbidden" }, { status: 403 });

  const url = new URL(req.url);
  const parsed = periodSchema.safeParse({
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  });
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "badDate" },
      { status: 400 },
    );
  const requested = url.searchParams.get("locale");
  const locale: Locale = routing.locales.includes(requested as Locale)
    ? (requested as Locale)
    : routing.defaultLocale;

  const data = await getAttendanceReport(parsed.data);
  const wb = buildAttendanceWorkbook(
    data,
    await reportLabels(locale, data.from, data.to),
    data.tz,
  );
  const buffer = await wb.xlsx.writeBuffer();

  await db.insert(schema.auditLog).values({
    actorType: "USER",
    actorId: user.id,
    action: "report.attendance.download",
    entity: "report",
    entityId: `${data.from}_${data.to}`,
  });

  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${reportFileName(data.from, data.to)}"`,
      "Cache-Control": "no-store",
    },
  });
}
