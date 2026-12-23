import "server-only";
import { and, asc, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  closeStaleWorkdays,
  getWorkdaySettings,
} from "@/features/attendance/service";
import { localDateKey } from "@/lib/time";
import { computeDay, type DayEvent } from "./compute";
import type { ReportData, ReportDayRow, ReportSummaryRow } from "./excel";
import type { Period } from "./period";

const { workday, attendanceEvent, employee } = schema;

/** Данные отчёта за период: строки по дням и сводка по сотрудникам. */
export async function getAttendanceReport(
  period: Period,
  now = new Date(),
): Promise<ReportData & { tz: string }> {
  await closeStaleWorkdays(now);
  const { settings } = await getWorkdaySettings();
  const today = localDateKey(now, settings.timezone);

  const [people, days] = await Promise.all([
    db
      .select({
        id: employee.id,
        name: employee.fullName,
        isActive: employee.isActive,
      })
      .from(employee)
      .orderBy(asc(employee.fullName)),
    db
      .select()
      .from(workday)
      .where(and(gte(workday.date, period.from), lte(workday.date, period.to)))
      .orderBy(asc(workday.date)),
  ]);
  const events = days.length
    ? await db
        .select({
          workdayId: attendanceEvent.workdayId,
          type: attendanceEvent.type,
          reason: attendanceEvent.reason,
          at: attendanceEvent.at,
          source: attendanceEvent.source,
        })
        .from(attendanceEvent)
        .where(
          inArray(
            attendanceEvent.workdayId,
            days.map((d) => d.id),
          ),
        )
    : [];
  const eventsByDay = new Map<string, DayEvent[]>();
  for (const e of events) {
    const list = eventsByDay.get(e.workdayId) ?? [];
    list.push(e);
    eventsByDay.set(e.workdayId, list);
  }
  const nameById = new Map(people.map((p) => [p.id, p.name]));

  const employeeOfRow: string[] = [];
  const dayRows: ReportDayRow[] = days.map((d) => {
    const open = d.state === "OPEN" && d.date === today;
    const t = computeDay(eventsByDay.get(d.id) ?? [], { open, now });
    employeeOfRow.push(d.employeeId);
    return {
      date: d.date,
      employee: nameById.get(d.employeeId) ?? "—",
      arrival: t.arrival ?? d.firstInAt,
      departure: t.departure,
      lateMinutes: d.isLate ? d.lateMinutes : 0,
      inOfficeMs: t.inOfficeMs,
      outMs: t.outMs,
      noCheckout: t.noCheckout || d.flags.includes("NO_CHECKOUT"),
      stillOpen: open,
    };
  });
  const totalsByEmp = new Map<string, { inOfficeMs: number; outMs: number }>();
  dayRows.forEach((r, i) => {
    const t = totalsByEmp.get(employeeOfRow[i]) ?? { inOfficeMs: 0, outMs: 0 };
    t.inOfficeMs += r.inOfficeMs;
    t.outMs += r.outMs;
    totalsByEmp.set(employeeOfRow[i], t);
  });
  dayRows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.employee.localeCompare(b.employee, "ru"),
  );

  // Сводка: все работающие сотрудники (даже без дней) и уволенные, если у них были дни
  const withDays = new Set(days.map((d) => d.employeeId));
  const summary: ReportSummaryRow[] = people
    .filter((p) => p.isActive || withDays.has(p.id))
    .map((p) => {
      const mine = days.filter((d) => d.employeeId === p.id);
      const t = totalsByEmp.get(p.id) ?? { inOfficeMs: 0, outMs: 0 };
      return {
        employee: p.name,
        days: mine.length,
        lates: mine.filter((d) => d.isLate).length,
        inOfficeMs: t.inOfficeMs,
        outMs: t.outMs,
      };
    });

  return {
    from: period.from,
    to: period.to,
    summary,
    days: dayRows,
    tz: settings.timezone,
  };
}
