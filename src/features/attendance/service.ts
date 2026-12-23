import "server-only";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  DEFAULT_TZ,
  isWorkingDay,
  lateDeadline,
  localDateKey,
  localTimeOn,
  type WorkdaySettings,
} from "@/lib/time";

const { officeSettings, holiday, workday, attendanceEvent, employee } = schema;

/** Настройки рабочего дня (из таблицы office_settings) и список праздников. */
export async function getWorkdaySettings() {
  const [[st], hs] = await Promise.all([
    db.select().from(officeSettings).where(eq(officeSettings.id, 1)),
    db.select({ date: holiday.date }).from(holiday),
  ]);
  const settings: WorkdaySettings = {
    workdayStart: st?.workdayStart ?? "09:00",
    lateGraceMinutes: st?.lateGraceMinutes ?? 5,
    workDays: st?.workDays ?? [1, 2, 3, 4, 5],
    timezone: st?.timezone ?? DEFAULT_TZ,
    holidays: hs.map((h) => h.date),
  };
  return {
    settings,
    office: st
      ? { lat: st.lat, lng: st.lng, radiusM: st.checkInRadiusM }
      : null,
    autoCloseTime: st?.autoCloseTime ?? "23:59",
    locationIntervalSec: st?.locationIntervalSec ?? 60,
    trackedEmployeeId: st?.trackedEmployeeId ?? null,
  };
}

/**
 * «Забыл отметить уход»: дни прошлых дат, которые остались открытыми,
 * закрываются в autoCloseTime той даты с флагом NO_CHECKOUT.
 * Вызывается перед каждой отметкой и при открытии страниц (вместо ночной задачи).
 */
export async function closeStaleWorkdays(
  now = new Date(),
  employeeId?: string,
) {
  const { settings, autoCloseTime } = await getWorkdaySettings();
  const today = localDateKey(now, settings.timezone);
  const stale = await db
    .select()
    .from(workday)
    .where(
      and(
        eq(workday.state, "OPEN"),
        lt(workday.date, today),
        employeeId ? eq(workday.employeeId, employeeId) : undefined,
      ),
    );
  for (const w of stale) {
    const closeAt = localTimeOn(w.date, autoCloseTime, settings.timezone);
    await db.transaction(async (tx) => {
      await tx
        .update(workday)
        .set({
          state: "CLOSED",
          endedAt: closeAt,
          closedBy: "AUTO",
          flags: [...new Set([...w.flags, "NO_CHECKOUT"])],
        })
        .where(eq(workday.id, w.id));
      await tx.insert(attendanceEvent).values({
        employeeId: w.employeeId,
        workdayId: w.id,
        type: "OUT",
        reason: "END_OF_DAY",
        at: closeAt,
        source: "AUTO",
      });
      // Если у сотрудника уже открыт более поздний день (например, сегодняшний),
      // его текущий статус не трогаем — закрываем только старый день
      const [newer] = await tx
        .select({ id: workday.id })
        .from(workday)
        .where(
          and(
            eq(workday.employeeId, w.employeeId),
            eq(workday.state, "OPEN"),
            gt(workday.date, w.date),
          ),
        )
        .limit(1);
      if (!newer)
        await tx
          .update(employee)
          .set({ status: "OFF", statusSince: closeAt })
          .where(eq(employee.id, w.employeeId));
    });
  }
  return stale.length;
}

export async function getWorkdayOn(employeeId: string, date: string) {
  const [w] = await db
    .select()
    .from(workday)
    .where(and(eq(workday.employeeId, employeeId), eq(workday.date, date)));
  return w ?? null;
}

/** Сегодняшний день сотрудника — только его собственные данные. */
export async function getMyToday(employeeId: string, now = new Date()) {
  await closeStaleWorkdays(now, employeeId);
  const { settings } = await getWorkdaySettings();
  const date = localDateKey(now, settings.timezone);
  const [emp] = await db
    .select({ status: employee.status })
    .from(employee)
    .where(eq(employee.id, employeeId));
  const day = await getWorkdayOn(employeeId, date);
  const events = day
    ? await db
        .select({
          type: attendanceEvent.type,
          reason: attendanceEvent.reason,
          at: attendanceEvent.at,
        })
        .from(attendanceEvent)
        .where(eq(attendanceEvent.workdayId, day.id))
        .orderBy(asc(attendanceEvent.at))
    : [];
  return {
    date,
    status: emp?.status ?? "OFF",
    workday: day
      ? {
          state: day.state,
          firstInAt: day.firstInAt,
          endedAt: day.endedAt,
          isLate: day.isLate,
          lateMinutes: day.lateMinutes,
          flags: day.flags,
        }
      : null,
    events,
  };
}

export type MyToday = Awaited<ReturnType<typeof getMyToday>>;

/** Для админа: отметки всех работающих сотрудников за сегодня. */
export async function getTodayOverview(now = new Date()) {
  await closeStaleWorkdays(now);
  const { settings } = await getWorkdaySettings();
  const date = localDateKey(now, settings.timezone);
  const deadline = lateDeadline(date, settings);
  const workingDay = isWorkingDay(date, settings);

  const people = await db
    .select({
      id: employee.id,
      fullName: employee.fullName,
      position: employee.position,
      avatarSeed: employee.avatarSeed,
      status: employee.status,
    })
    .from(employee)
    .where(eq(employee.isActive, true))
    .orderBy(asc(employee.fullName));
  const days = people.length
    ? await db
        .select()
        .from(workday)
        .where(
          and(
            eq(workday.date, date),
            inArray(
              workday.employeeId,
              people.map((p) => p.id),
            ),
          ),
        )
    : [];
  const byEmp = new Map(days.map((d) => [d.employeeId, d]));
  const rows = people.map((p) => ({ ...p, workday: byEmp.get(p.id) ?? null }));

  return {
    date,
    workingDay,
    deadline,
    afterDeadline: now.getTime() > deadline.getTime(),
    settings: {
      workdayStart: settings.workdayStart,
      lateGraceMinutes: settings.lateGraceMinutes,
    },
    notCheckedIn: rows.filter((r) => !r.workday),
    late: rows
      .filter((r) => r.workday?.isLate)
      .sort(
        (a, b) => (b.workday?.lateMinutes ?? 0) - (a.workday?.lateMinutes ?? 0),
      ),
    checkedIn: rows.filter((r) => r.workday).length,
    total: rows.length,
  };
}

export type TodayOverview = Awaited<ReturnType<typeof getTodayOverview>>;
