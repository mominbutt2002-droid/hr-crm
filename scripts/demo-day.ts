// Демо-день для имитации: отмечает приход за сегодня вымышленным сотрудникам.
// Трое в офисе, один на выезде по своей заявке, одна на обеде.
// Запуск: pnpm db:demo-day (сегодняшние отметки этих сотрудников перезаписываются).
import { and, eq, inArray, ne } from "drizzle-orm";
import { db, schema as s } from "../src/db";
import {
  calcLateness,
  localDateKey,
  localTimeOn,
  type WorkdaySettings,
} from "../src/lib/time";

const plan: {
  login: string;
  status: "IN" | "OUT";
  reason?: "TASK" | "LUNCH";
}[] = [
  { login: "madina", status: "IN" },
  { login: "timur", status: "IN" },
  { login: "nilufar", status: "IN" },
  { login: "bekzod", status: "OUT", reason: "TASK" },
  { login: "sevara", status: "OUT", reason: "LUNCH" },
];

async function main() {
  const [st] = await db.select().from(s.officeSettings);
  const hs = await db.select({ date: s.holiday.date }).from(s.holiday);
  const settings: WorkdaySettings = {
    workdayStart: st.workdayStart,
    lateGraceMinutes: st.lateGraceMinutes,
    workDays: st.workDays,
    timezone: st.timezone,
    holidays: hs.map((h) => h.date),
  };
  const now = new Date();
  const today = localDateKey(now, settings.timezone);

  const people = await db
    .select({
      id: s.employee.id,
      login: s.user.username,
      name: s.employee.fullName,
    })
    .from(s.employee)
    .innerJoin(s.user, eq(s.user.id, s.employee.userId))
    .where(
      inArray(
        s.user.username,
        plan.map((p) => p.login),
      ),
    );

  // Сначала убираем сегодняшние отметки этих сотрудников
  const ids = people.map((p) => p.id);
  await db
    .delete(s.workday)
    .where(and(eq(s.workday.date, today), inArray(s.workday.employeeId, ids)));
  await db
    .delete(s.employeePosition)
    .where(inArray(s.employeePosition.employeeId, ids));

  for (const [i, p] of plan.entries()) {
    const e = people.find((x) => x.login === p.login);
    if (!e) continue;
    // Приход 08:50, 08:54… или, если сейчас раньше, — полчаса назад
    const planned = new Date(
      localTimeOn(today, "08:50", settings.timezone).getTime() +
        i * 4 * 60_000 +
        i * 37_000,
    );
    const arrive =
      planned.getTime() < now.getTime() - 60 * 60_000
        ? planned
        : new Date(now.getTime() - 30 * 60_000);
    const late = calcLateness(arrive, settings);
    const workdayId = crypto.randomUUID();
    await db.insert(s.workday).values({
      id: workdayId,
      employeeId: e.id,
      date: today,
      firstInAt: arrive,
      isLate: late.isLate,
      lateMinutes: late.lateMinutes,
      flags: ["DEMO"],
    });
    await db.insert(s.attendanceEvent).values({
      employeeId: e.id,
      workdayId,
      type: "IN",
      at: arrive,
      source: "WEB",
    });

    let requestId: string | null = null;
    if (p.status === "OUT") {
      if (p.reason === "TASK") {
        const [r] = await db
          .select({ id: s.request.id, status: s.request.status })
          .from(s.request)
          .where(
            and(eq(s.request.assigneeId, e.id), ne(s.request.status, "DONE")),
          );
        requestId = r?.id ?? null;
        // Выезд на заявку переводит её «в работу»
        if (r && (r.status === "NEW" || r.status === "ASSIGNED"))
          await db
            .update(s.request)
            .set({ status: "IN_PROGRESS" })
            .where(eq(s.request.id, r.id));
      }
      await db.insert(s.attendanceEvent).values({
        employeeId: e.id,
        workdayId,
        type: "OUT",
        reason: requestId
          ? "TASK"
          : p.reason === "TASK"
            ? "PERSONAL"
            : p.reason,
        requestId,
        at: new Date(now.getTime() - 2 * 60_000),
        source: "WEB",
      });
    }
    await db
      .update(s.employee)
      .set({ status: p.status, statusSince: now })
      .where(eq(s.employee.id, e.id));
    console.log(
      `${e.name}: ${p.status === "IN" ? "в офисе" : `вне офиса (${requestId ? "выезд на заявку" : "обед"})`}`,
    );
  }
  console.log(
    `Готово: демо-день ${today}. Теперь включите имитацию: pnpm sim on`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
