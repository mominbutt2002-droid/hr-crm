// Правила приёма точек. Чистые функции — покрыты тестами (rules.test.ts).
import type { PositionSource, Status } from "@/db/schema";
import type { PositionReport } from "./schema";

export type ReportContext = {
  /** Открыт ли сегодня рабочий день (между первым приходом и «концом дня»). */
  workdayOpen: boolean;
  status: Status;
  isActive: boolean;
  /** Единственный сотрудник, за которым ведётся слежение по геопозиции телефона. */
  isTracked?: boolean;
};

export type Rejection =
  | "unknownEmployee"
  | "notCheckedIn"
  | "indoorNeedsIn"
  | "outdoorNeedsOut"
  | "notYours"
  | "badTime";

/** Насколько точка может быть старой или «из будущего» (часы устройства). */
export const MAX_AGE_MS = 10 * 60_000;
export const MAX_FUTURE_MS = 60_000;

/**
 * Можно ли записать точку:
 * - только в открытый рабочий день (до прихода и после конца дня — ничего);
 * - точка на плане — только в статусе «В офисе»;
 * - точка в городе — только в статусе «Вне офиса», либо телеметрия слежения
 *   от выбранного сотрудника в статусе «В офисе» (статус посещаемости не меняется);
 * - телефон присылает только своё положение.
 */
export function checkReport(
  report: PositionReport,
  ctx: ReportContext | null,
  opts: { now: Date; onlyEmployeeId?: string; source?: PositionSource },
): Rejection | null {
  if (opts.onlyEmployeeId && opts.onlyEmployeeId !== report.employeeId)
    return "notYours";
  if (!ctx || !ctx.isActive) return "unknownEmployee";
  if (report.at) {
    const diff = opts.now.getTime() - report.at.getTime();
    if (diff > MAX_AGE_MS || diff < -MAX_FUTURE_MS) return "badTime";
  }
  if (!ctx.workdayOpen || ctx.status === "OFF") return "notCheckedIn";
  if (report.kind === "INDOOR" && ctx.status !== "IN") return "indoorNeedsIn";
  if (report.kind === "OUTDOOR" && ctx.status !== "OUT") {
    const isTracking =
      opts.source === "PHONE" && ctx.isTracked && ctx.status === "IN";
    if (!isTracking) return "outdoorNeedsOut";
  }
  return null;
}
