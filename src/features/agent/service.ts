import "server-only";
import { and, asc, count, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  closeStaleWorkdays,
  getTodayOverview,
  getWorkdaySettings,
} from "@/features/attendance/service";
import { getLiveSnapshot } from "@/features/positions/service";
import type { Period } from "@/features/reports/period";
import { getAttendanceReport } from "@/features/reports/queries";
import { localDateKey } from "@/lib/time";
import {
  type Candidate,
  findByName,
  parseRequestNumber,
  pickFreeEmployee,
  planAssign,
} from "./rules";

const { employee, department, desk, request, client, workday, auditLog } =
  schema;

/** Ошибка с кодом: MCP-сервер превращает её в понятное сообщение. */
export class AgentError extends Error {
  constructor(
    public code: string,
    public params: Record<string, unknown> = {},
    public httpStatus = 400,
  ) {
    super(code);
  }
}

const ACTIVE_REQUEST = ["ASSIGNED", "IN_PROGRESS"] as const;

async function tz() {
  return (await getWorkdaySettings()).settings.timezone;
}
function hm(d: Date | null | undefined, timeZone: string) {
  if (!d) return null;
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Все работающие сотрудники с отделом и местом. */
async function staff(activeOnly = true) {
  return db
    .select({
      id: employee.id,
      name: employee.fullName,
      position: employee.position,
      department: department.nameRu,
      status: employee.status,
      statusSince: employee.statusSince,
      outReason: employee.outReason,
      isActive: employee.isActive,
      desk: desk.code,
    })
    .from(employee)
    .leftJoin(department, eq(department.id, employee.departmentId))
    .leftJoin(desk, eq(desk.id, employee.deskId))
    .where(activeOnly ? eq(employee.isActive, true) : undefined)
    .orderBy(asc(employee.fullName));
}

/** Где сейчас все сотрудники и в каком статусе. */
export async function whereIsEveryone(now = new Date()) {
  const [snap, people, timeZone] = await Promise.all([
    getLiveSnapshot(now),
    staff(),
    tz(),
  ]);
  const live = new Map(snap.people.map((p) => [p.id, p]));
  const zones = new Map(snap.zones.map((z) => [z.id, z]));
  return {
    at: hm(now, timeZone),
    date: localDateKey(now, timeZone),
    people: people.map((p) => {
      const l = live.get(p.id);
      const pos = l?.position;
      let place: Record<string, unknown> | null = null;
      if (pos?.kind === "INDOOR") {
        const z = pos.zoneId ? zones.get(pos.zoneId) : undefined;
        place = {
          kind: "OFFICE",
          zone: z ? { type: z.type, label: z.label } : null,
          updatedAt: hm(new Date(pos.at), timeZone),
        };
      } else if (pos?.kind === "OUTDOOR") {
        place = {
          kind: "CITY",
          lat: Number(pos.lat.toFixed(5)),
          lng: Number(pos.lng.toFixed(5)),
          updatedAt: hm(new Date(pos.at), timeZone),
        };
      }
      return {
        name: p.name,
        position: p.position,
        department: p.department,
        status: p.status,
        since: hm(p.statusSince, timeZone),
        outReason: p.status === "OUT" ? (l?.outReason ?? p.outReason) : null,
        desk: p.desk,
        request: l?.target
          ? { number: l.target.requestNumber, client: l.target.label }
          : null,
        place,
      };
    }),
  };
}

/** Найти сотрудника по имени (часть ФИО, кириллица или латиница). */
export async function findEmployee(query: string, now = new Date()) {
  await closeStaleWorkdays(now);
  const all = await staff(false);
  const found = findByName(all, query).slice(0, 10);
  if (found.length === 0) throw new AgentError("employeeNotFound", { query });
  const timeZone = await tz();
  const today = localDateKey(now, timeZone);
  const ids = found.map((f) => f.id);
  const [snap, days, reqs] = await Promise.all([
    getLiveSnapshot(now),
    db
      .select()
      .from(workday)
      .where(and(inArray(workday.employeeId, ids), eq(workday.date, today))),
    db
      .select({
        assigneeId: request.assigneeId,
        number: request.number,
        title: request.title,
        status: request.status,
        client: client.name,
      })
      .from(request)
      .innerJoin(client, eq(client.id, request.clientId))
      .where(
        and(
          inArray(request.assigneeId, ids),
          inArray(request.status, [...ACTIVE_REQUEST]),
        ),
      )
      .orderBy(asc(request.number)),
  ]);
  return {
    query,
    people: found.map((p) => {
      const d = days.find((x) => x.employeeId === p.id);
      const l = snap.people.find((x) => x.id === p.id);
      return {
        name: p.name,
        position: p.position,
        department: p.department,
        isActive: p.isActive,
        status: p.status,
        since: hm(p.statusSince, timeZone),
        outReason: p.status === "OUT" ? (l?.outReason ?? p.outReason) : null,
        desk: p.desk,
        today: d
          ? {
              arrival: hm(d.firstInAt, timeZone),
              departure: d.state === "CLOSED" ? hm(d.endedAt, timeZone) : null,
              lateMinutes: d.isLate ? d.lateMinutes : 0,
            }
          : null,
        activeRequests: reqs
          .filter((r) => r.assigneeId === p.id)
          .map(({ assigneeId: _, ...r }) => r),
      };
    }),
  };
}

/** Кто сегодня опоздал и на сколько. */
export async function lateToday(now = new Date()) {
  const [o, timeZone] = await Promise.all([getTodayOverview(now), tz()]);
  return {
    date: o.date,
    workingDay: o.workingDay,
    workdayStart: o.settings.workdayStart,
    lateAfter: hm(o.deadline, timeZone),
    checkedIn: o.checkedIn,
    total: o.total,
    late: o.late.map((r) => ({
      name: r.fullName,
      arrival: hm(r.workday?.firstInAt, timeZone),
      lateMinutes: r.workday?.lateMinutes ?? 0,
    })),
    // Не пришли — только когда уже прошло время опоздания в рабочий день
    notCheckedIn:
      o.workingDay && o.afterDeadline
        ? o.notCheckedIn.map((r) => r.fullName)
        : [],
  };
}

const MAX_DAY_ROWS = 200;

/** Сводка прихода и ухода за период (как в Excel-отчёте). */
export async function attendanceSummary(
  period: Period,
  employeeQuery?: string,
  now = new Date(),
) {
  const r = await getAttendanceReport(period, now);
  const minutes = (ms: number) => Math.round(ms / 60000);
  let summary = r.summary;
  let days = r.days;
  if (employeeQuery?.trim()) {
    const names = new Set(
      findByName(
        summary.map((s) => ({ name: s.employee })),
        employeeQuery,
      ).map((x) => x.name),
    );
    if (names.size === 0)
      throw new AgentError("employeeNotFound", { query: employeeQuery });
    summary = summary.filter((s) => names.has(s.employee));
    days = days.filter((d) => names.has(d.employee));
  }
  return {
    from: r.from,
    to: r.to,
    summary: summary.map((s) => ({
      name: s.employee,
      daysAtWork: s.days,
      lates: s.lates,
      inOfficeMinutes: minutes(s.inOfficeMs),
      outsideMinutes: minutes(s.outMs),
    })),
    days: days.slice(0, MAX_DAY_ROWS).map((d) => ({
      date: d.date,
      name: d.employee,
      arrival: hm(d.arrival, r.tz),
      departure: hm(d.departure, r.tz),
      departureNote: d.stillOpen
        ? "STILL_AT_WORK"
        : d.noCheckout
          ? "NO_CHECKOUT"
          : null,
      lateMinutes: d.lateMinutes,
      inOfficeMinutes: minutes(d.inOfficeMs),
      outsideMinutes: minutes(d.outMs),
    })),
    daysTotal: days.length,
    daysShown: Math.min(days.length, MAX_DAY_ROWS),
  };
}

/** Назначить заявку свободному сотруднику в офисе. */
export async function assignRequest(
  input: { request: string; employee?: string; reassign?: boolean },
  now = new Date(),
) {
  const number = parseRequestNumber(input.request);
  if (!number)
    throw new AgentError("badRequestNumber", { input: input.request });
  await closeStaleWorkdays(now);

  const [req] = await db
    .select({
      id: request.id,
      number: request.number,
      title: request.title,
      status: request.status,
      assigneeId: request.assigneeId,
      client: client.name,
    })
    .from(request)
    .innerJoin(client, eq(client.id, request.clientId))
    .where(eq(request.number, number));
  if (!req) throw new AgentError("requestNotFound", { number }, 404);

  const people = await staff();
  const previous = req.assigneeId
    ? (await staff(false)).find((p) => p.id === req.assigneeId)
    : undefined;
  const plan = planAssign(req, input.reassign);
  if (!plan.ok)
    throw new AgentError(
      plan.error,
      {
        number,
        assignee: previous?.name ?? null,
      },
      409,
    );

  const timeZone = await tz();
  const today = localDateKey(now, timeZone);
  const [open, active] = await Promise.all([
    db
      .select({ employeeId: workday.employeeId })
      .from(workday)
      .where(and(eq(workday.date, today), eq(workday.state, "OPEN"))),
    db
      .select({ id: request.assigneeId, n: count() })
      .from(request)
      .where(
        and(
          inArray(request.status, [...ACTIVE_REQUEST]),
          ne(request.id, req.id),
        ),
      )
      .groupBy(request.assigneeId),
  ]);
  const openIds = new Set(open.map((o) => o.employeeId));
  const activeBy = new Map(active.map((a) => [a.id, a.n]));
  const candidates: Candidate[] = people
    .filter((p) => p.id !== req.assigneeId)
    .map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      hasOpenDay: openIds.has(p.id),
      activeRequests: activeBy.get(p.id) ?? 0,
      statusSince: p.statusSince,
    }));

  let preferredId: string | undefined;
  if (input.employee?.trim()) {
    const m = findByName(people, input.employee);
    if (m.length === 0)
      throw new AgentError("employeeNotFound", { query: input.employee }, 404);
    if (m.length > 1)
      throw new AgentError("employeeAmbiguous", {
        query: input.employee,
        names: m.map((x) => x.name),
      });
    if (m[0].id === req.assigneeId)
      throw new AgentError("sameAssignee", { number, name: m[0].name }, 409);
    preferredId = m[0].id;
  }

  const pick = pickFreeEmployee(candidates, preferredId);
  if (!pick.ok) {
    if (pick.error === "noFreeEmployee") {
      const inOffice = candidates.filter((c) => c.status === "IN");
      throw new AgentError(
        "noFreeEmployee",
        {
          inOffice: inOffice.length,
          busy: inOffice.filter((c) => c.activeRequests > 0).length,
        },
        409,
      );
    }
    const p = people.find((x) => x.id === pick.employee.id);
    throw new AgentError(
      pick.error,
      {
        name: pick.employee.name,
        status: pick.employee.status,
        activeRequests: pick.employee.activeRequests,
        outReason: p?.outReason ?? null,
      },
      409,
    );
  }

  const chosen = people.find((p) => p.id === pick.employee.id);
  const after = { status: plan.status, assigneeId: pick.employee.id };
  await db.transaction(async (tx) => {
    await tx.update(request).set(after).where(eq(request.id, req.id));
    await tx.insert(auditLog).values({
      actorType: "AGENT",
      actorId: "mcp",
      action: "request.assign",
      entity: "request",
      entityId: req.id,
      before: { status: req.status, assigneeId: req.assigneeId },
      after,
    });
  });

  return {
    number: req.number,
    title: req.title,
    client: req.client,
    status: plan.status,
    assignee: {
      name: chosen?.name ?? pick.employee.name,
      desk: chosen?.desk ?? null,
    },
    previousAssignee: previous?.name ?? null,
  };
}
