"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/session";
import { calcLateness, distanceM, localDateKey } from "@/lib/time";
import { planCheckIn, planCheckOut } from "./rules";
import {
  closeStaleWorkdays,
  getWorkdayOn,
  getWorkdaySettings,
} from "./service";

export type AttendanceResult = { ok: true } | { ok: false; error: string };

const { employee, workday, attendanceEvent, auditLog } = schema;

const geoSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000).optional(),
  })
  .nullable();

const checkInSchema = z.object({
  geo: geoSchema,
  confirmReopen: z.boolean().default(false),
});

/** Сотрудник текущего пользователя. Отмечаться можно только за себя. */
async function me() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [e] = await db
    .select({
      id: employee.id,
      status: employee.status,
      isActive: employee.isActive,
    })
    .from(employee)
    .where(eq(employee.userId, user.id));
  return e?.isActive ? { user, employee: e } : null;
}

function done(): AttendanceResult {
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}

/** «Я пришёл». Время берётся на сервере, а не из браузера. */
export async function checkIn(input: unknown): Promise<AttendanceResult> {
  const ctx = await me();
  if (!ctx) return { ok: false, error: "forbidden" };
  const parsed = checkInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const { geo, confirmReopen } = parsed.data;

  const now = new Date();
  await closeStaleWorkdays(now, ctx.employee.id);
  const [fresh] = await db
    .select({ status: employee.status })
    .from(employee)
    .where(eq(employee.id, ctx.employee.id));
  const { settings, office } = await getWorkdaySettings();
  const date = localDateKey(now, settings.timezone);
  const day = await getWorkdayOn(ctx.employee.id, date);

  const plan = planCheckIn(
    fresh?.status ?? "OFF",
    day ? { state: day.state } : null,
    confirmReopen,
  );
  if (!plan.ok) return { ok: false, error: plan.error };

  // Дальше 150 м от офиса — не запрещаем, а помечаем; без геопозиции — флаг NO_GEO
  const flags: string[] = [];
  if (!geo) flags.push("NO_GEO");
  else if (office && distanceM(geo, office) > office.radiusM)
    flags.push("OUTSIDE_RADIUS");

  try {
    await db.transaction(async (tx) => {
      let workdayId = day?.id;
      if (plan.kind === "OPEN_NEW") {
        const late = calcLateness(now, settings);
        workdayId = crypto.randomUUID();
        await tx.insert(workday).values({
          id: workdayId,
          employeeId: ctx.employee.id,
          date,
          firstInAt: now,
          isLate: late.isLate,
          lateMinutes: late.lateMinutes,
          flags,
        });
      } else if (day) {
        // Повторный приход: опоздание не пересчитывается
        await tx
          .update(workday)
          .set({
            state: "OPEN",
            endedAt: null,
            closedBy: null,
            flags: [
              ...new Set([
                ...day.flags,
                ...flags,
                ...(plan.kind === "REOPEN" ? ["REOPENED"] : []),
              ]),
            ],
          })
          .where(eq(workday.id, day.id));
      }
      if (!workdayId) throw new Error("NO_WORKDAY");
      await tx.insert(attendanceEvent).values({
        employeeId: ctx.employee.id,
        workdayId,
        type: "IN",
        at: now,
        lat: geo?.lat,
        lng: geo?.lng,
        accuracyM: geo?.accuracy,
      });
      await tx
        .update(employee)
        .set({ status: "IN", statusSince: now })
        .where(eq(employee.id, ctx.employee.id));
      await tx.insert(auditLog).values({
        actorType: "USER",
        actorId: ctx.user.id,
        action: `attendance.in.${plan.kind.toLowerCase()}`,
        entity: "workday",
        entityId: workdayId,
        after: { at: now.toISOString(), flags },
      });
    });
  } catch {
    // Два нажатия одновременно: второе упрётся в уникальный индекс (сотрудник + дата)
    return { ok: false, error: "alreadyIn" };
  }
  return done();
}

/** «Закончить работу» — уход с причиной «конец дня». */
export async function finishDay(): Promise<AttendanceResult> {
  const ctx = await me();
  if (!ctx) return { ok: false, error: "forbidden" };
  const now = new Date();
  await closeStaleWorkdays(now, ctx.employee.id);
  const [fresh] = await db
    .select({ status: employee.status })
    .from(employee)
    .where(eq(employee.id, ctx.employee.id));
  const { settings } = await getWorkdaySettings();
  const day = await getWorkdayOn(
    ctx.employee.id,
    localDateKey(now, settings.timezone),
  );

  const plan = planCheckOut(
    fresh?.status ?? "OFF",
    day ? { state: day.state } : null,
    "END_OF_DAY",
  );
  if (!plan.ok || !day)
    return { ok: false, error: plan.ok ? "notCheckedIn" : plan.error };

  await db.transaction(async (tx) => {
    await tx
      .update(workday)
      .set({ state: "CLOSED", endedAt: now, closedBy: "USER" })
      .where(eq(workday.id, day.id));
    await tx.insert(attendanceEvent).values({
      employeeId: ctx.employee.id,
      workdayId: day.id,
      type: "OUT",
      reason: "END_OF_DAY",
      at: now,
    });
    await tx
      .update(employee)
      .set({ status: "OFF", statusSince: now })
      .where(eq(employee.id, ctx.employee.id));
    await tx.insert(auditLog).values({
      actorType: "USER",
      actorId: ctx.user.id,
      action: "attendance.out.end_of_day",
      entity: "workday",
      entityId: day.id,
      after: { at: now.toISOString() },
    });
  });
  return done();
}
