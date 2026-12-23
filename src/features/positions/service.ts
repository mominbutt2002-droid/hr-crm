import "server-only";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { PositionSource, Status } from "@/db/schema";
import {
  closeStaleWorkdays,
  getWorkdaySettings,
} from "@/features/attendance/service";
import { pointInRect } from "@/features/office/geometry";
import { localDateKey } from "@/lib/time";
import { POSITIONS_CHANGED, positionsBus } from "./bus";
import { checkReport, type Rejection, type ReportContext } from "./rules";
import type { PositionReport } from "./schema";

const {
  employee,
  workday,
  employeePosition,
  locationPoint,
  officeZone,
  desk,
  attendanceEvent,
  request,
  client,
} = schema;

export type IngestResult = {
  accepted: number;
  rejected: { index: number; employeeId: string; reason: Rejection }[];
};

/**
 * Единая точка приёма положения сотрудников: имитация, телефон, датчики.
 * Проверяет правила (рабочий день открыт, статус подходит), сохраняет текущее
 * положение и историю маршрута, сообщает подписчикам об изменении.
 */
export async function ingestPositions(
  source: PositionSource,
  positions: PositionReport[],
  opts: { onlyEmployeeId?: string } = {},
): Promise<IngestResult> {
  const now = new Date();
  await closeStaleWorkdays(now);
  const { settings, trackedEmployeeId } = await getWorkdaySettings();
  const today = localDateKey(now, settings.timezone);
  const ids = [...new Set(positions.map((p) => p.employeeId))];

  const [emps, days, zones] = await Promise.all([
    db
      .select({
        id: employee.id,
        status: employee.status,
        isActive: employee.isActive,
      })
      .from(employee)
      .where(inArray(employee.id, ids)),
    db
      .select({
        id: workday.id,
        employeeId: workday.employeeId,
        state: workday.state,
      })
      .from(workday)
      .where(and(eq(workday.date, today), inArray(workday.employeeId, ids))),
    db.select().from(officeZone),
  ]);
  const empById = new Map(emps.map((e) => [e.id, e]));
  const dayByEmp = new Map(days.map((d) => [d.employeeId, d]));

  const result: IngestResult = { accepted: 0, rejected: [] };
  // Из пачки берём последнюю точку каждого сотрудника как текущую
  const latest = new Map<
    string,
    { report: PositionReport; workdayId: string; at: Date }
  >();
  const history: (typeof locationPoint.$inferInsert)[] = [];

  positions.forEach((report, index) => {
    const e = empById.get(report.employeeId);
    const d = dayByEmp.get(report.employeeId);
    const ctx: ReportContext | null = e
      ? {
          status: e.status,
          isActive: e.isActive,
          workdayOpen: d?.state === "OPEN",
          isTracked: e.id === trackedEmployeeId,
        }
      : null;
    const reason = checkReport(report, ctx, {
      now,
      onlyEmployeeId: opts.onlyEmployeeId,
      source,
    });
    if (reason || !d) {
      result.rejected.push({
        index,
        employeeId: report.employeeId,
        reason: reason ?? "notCheckedIn",
      });
      return;
    }
    const at = report.at ?? now;
    const prev = latest.get(report.employeeId);
    if (!prev || prev.at <= at)
      latest.set(report.employeeId, { report, workdayId: d.id, at });
    if (report.kind === "OUTDOOR") {
      history.push({
        employeeId: report.employeeId,
        workdayId: d.id,
        at,
        lat: report.lat,
        lng: report.lng,
        accuracyM: report.accuracy,
        source,
      });
    }
    result.accepted++;
  });

  if (latest.size) {
    await db.transaction(async (tx) => {
      for (const [employeeId, { report, workdayId, at }] of latest) {
        // Телеметрия слежения не должна перезаписывать положение «В офисе»
        // и переводить человека в статус «Вне офиса» — статус меняет только отметка.
        const trackingOnly =
          report.kind === "OUTDOOR" &&
          source === "PHONE" &&
          empById.get(employeeId)?.status === "IN";
        if (trackingOnly) continue;
        const zone =
          report.kind === "INDOOR"
            ? zones
                .filter((z) => pointInRect(report, z))
                .sort((a, b) => a.w * a.h - b.w * b.h)[0]
            : undefined;
        const values = {
          employeeId,
          workdayId,
          kind: report.kind,
          x: report.kind === "INDOOR" ? report.x : null,
          y: report.kind === "INDOOR" ? report.y : null,
          zoneId: zone?.id ?? null,
          lat: report.kind === "OUTDOOR" ? report.lat : null,
          lng: report.kind === "OUTDOOR" ? report.lng : null,
          accuracyM:
            report.kind === "OUTDOOR" ? (report.accuracy ?? null) : null,
          source,
          at,
        };
        await tx.insert(employeePosition).values(values).onConflictDoUpdate({
          target: employeePosition.employeeId,
          set: values,
        });
      }
      if (history.length) await tx.insert(locationPoint).values(history);
    });
    positionsBus.emit(POSITIONS_CHANGED);
  }
  return result;
}

/** Сотрудник текущего пользователя (для телефона — только своё положение). */
export async function employeeIdForUser(userId: string) {
  const [e] = await db
    .select({ id: employee.id })
    .from(employee)
    .where(eq(employee.userId, userId));
  return e?.id ?? null;
}

export type LivePerson = {
  id: string;
  name: string;
  avatarSeed: string | null;
  status: Status;
  desk: { x: number; y: number; code: string } | null;
  /** Где сейчас: на плане или в городе; null — положение ещё не приходило. */
  position:
    | {
        kind: "INDOOR";
        x: number;
        y: number;
        zoneId: string | null;
        source: PositionSource;
        at: string;
      }
    | {
        kind: "OUTDOOR";
        lat: number;
        lng: number;
        source: PositionSource;
        at: string;
      }
    | null;
  /** Причина выхода и цель поездки (адрес заявки), если сотрудник вне офиса. */
  outReason: string | null;
  target: {
    lat: number;
    lng: number;
    label: string;
    requestNumber: string;
  } | null;
  trail: [number, number][]; // [lng, lat] — маршрут за сегодня
  /** Время последней отметки (приход или уход) за сегодня, ISO. */
  lastMarkAt: string | null;
};

/** Состояние слежения за выбранным сотрудником (геопозиция телефона с момента прихода). */
export type TrackedState = {
  employeeId: string | null;
  name: string | null;
  status: Status | null;
  since: string | null; // время прихода, ISO
  point: {
    lat: number;
    lng: number;
    accuracyM: number | null;
    at: string;
  } | null;
  trail: [number, number][]; // [lng, lat], по возрастанию времени
};

/**
 * Снимок «кто где» на сейчас. Только сотрудники с открытым рабочим днём:
 * до прихода и после конца дня положение не показывается.
 */
export async function getLiveSnapshot(now = new Date()) {
  await closeStaleWorkdays(now);
  const { settings, office, trackedEmployeeId } = await getWorkdaySettings();
  const today = localDateKey(now, settings.timezone);

  const rows = await db
    .select({
      id: employee.id,
      name: employee.fullName,
      avatarSeed: employee.avatarSeed,
      status: employee.status,
      workdayId: workday.id,
      firstInAt: workday.firstInAt,
      deskX: desk.x,
      deskY: desk.y,
      deskCode: desk.code,
    })
    .from(employee)
    .innerJoin(
      workday,
      and(
        eq(workday.employeeId, employee.id),
        eq(workday.date, today),
        eq(workday.state, "OPEN"),
      ),
    )
    .leftJoin(desk, eq(desk.id, employee.deskId))
    .where(eq(employee.isActive, true));
  const ids = rows.map((r) => r.id);
  const workdayIds = rows.map((r) => r.workdayId);

  const [positions, outEvents, trails, zones] = await Promise.all([
    ids.length
      ? db
          .select()
          .from(employeePosition)
          .where(inArray(employeePosition.employeeId, ids))
      : [],
    ids.length
      ? db
          .select({
            employeeId: attendanceEvent.employeeId,
            type: attendanceEvent.type,
            reason: attendanceEvent.reason,
            at: attendanceEvent.at,
            requestNumber: request.number,
            requestTitle: request.title,
            rLat: request.lat,
            rLng: request.lng,
            cLat: client.lat,
            cLng: client.lng,
            clientName: client.name,
          })
          .from(attendanceEvent)
          .leftJoin(request, eq(request.id, attendanceEvent.requestId))
          .leftJoin(client, eq(client.id, request.clientId))
          .where(inArray(attendanceEvent.workdayId, workdayIds))
          .orderBy(desc(attendanceEvent.at))
      : [],
    ids.length
      ? db
          .select({
            employeeId: locationPoint.employeeId,
            lat: locationPoint.lat,
            lng: locationPoint.lng,
            accuracyM: locationPoint.accuracyM,
            at: locationPoint.at,
          })
          .from(locationPoint)
          .where(
            and(
              inArray(locationPoint.workdayId, workdayIds),
              gte(locationPoint.at, new Date(now.getTime() - 3 * 3600_000)),
            ),
          )
          .orderBy(desc(locationPoint.at))
      : [],
    db.select().from(officeZone),
  ]);

  const people: LivePerson[] = rows.map((r) => {
    const pos = positions.find(
      (p) => p.employeeId === r.id && p.workdayId === r.workdayId,
    );
    const lastEvent = outEvents.find((e) => e.employeeId === r.id);
    const lastOut =
      r.status === "OUT" && lastEvent?.type === "OUT" ? lastEvent : null;
    // Положение показываем, только если оно соответствует текущему статусу
    let position: LivePerson["position"] = null;
    if (
      pos?.kind === "INDOOR" &&
      r.status === "IN" &&
      pos.x != null &&
      pos.y != null
    )
      position = {
        kind: "INDOOR",
        x: pos.x,
        y: pos.y,
        zoneId: pos.zoneId,
        source: pos.source,
        at: pos.at.toISOString(),
      };
    if (
      pos?.kind === "OUTDOOR" &&
      r.status === "OUT" &&
      pos.lat != null &&
      pos.lng != null
    )
      position = {
        kind: "OUTDOOR",
        lat: pos.lat,
        lng: pos.lng,
        source: pos.source,
        at: pos.at.toISOString(),
      };
    const tLat = lastOut?.rLat ?? lastOut?.cLat;
    const tLng = lastOut?.rLng ?? lastOut?.cLng;
    return {
      id: r.id,
      name: r.name,
      avatarSeed: r.avatarSeed,
      status: r.status,
      desk:
        r.deskX != null && r.deskY != null && r.deskCode
          ? { x: r.deskX, y: r.deskY, code: r.deskCode }
          : null,
      position,
      outReason: lastOut?.reason ?? null,
      target:
        lastOut?.reason === "TASK" && tLat != null && tLng != null
          ? {
              lat: tLat,
              lng: tLng,
              label: lastOut.clientName ?? lastOut.requestTitle ?? "",
              requestNumber: lastOut.requestNumber ?? "",
            }
          : null,
      trail:
        r.status === "OUT"
          ? trails
              .filter(
                (t) =>
                  t.employeeId === r.id && (!lastOut || t.at >= lastOut.at),
              )
              .slice(0, 200)
              .reverse()
              .map((t) => [t.lng, t.lat] as [number, number])
          : [],
      lastMarkAt: lastEvent?.at.toISOString() ?? null,
    };
  });

  const trackedRow = trackedEmployeeId
    ? (rows.find((r) => r.id === trackedEmployeeId) ?? null)
    : null;
  const trackedPoints = trackedRow
    ? trails
        .filter((t) => t.employeeId === trackedRow.id)
        .slice(0, 200)
        .reverse()
    : [];
  const lastPoint = trackedPoints.at(-1) ?? null;
  const tracked: TrackedState = {
    employeeId: trackedEmployeeId,
    name: trackedRow?.name ?? null,
    status: trackedRow?.status ?? null,
    since: trackedRow?.firstInAt.toISOString() ?? null,
    point: lastPoint
      ? {
          lat: lastPoint.lat,
          lng: lastPoint.lng,
          accuracyM: lastPoint.accuracyM,
          at: lastPoint.at.toISOString(),
        }
      : null,
    trail: trackedPoints.map((t) => [t.lng, t.lat] as [number, number]),
  };

  return {
    at: now.toISOString(),
    office,
    tracked,
    zones: zones.map((z) => ({
      id: z.id,
      type: z.type,
      label: z.label,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    })),
    people,
  };
}

export type LiveSnapshot = Awaited<ReturnType<typeof getLiveSnapshot>>;
