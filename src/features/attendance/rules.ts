// Переходы статусов при отметках. Чистые функции — покрыты тестами (rules.test.ts).
import type { OutReason, Status } from "@/db/schema";

export type TodayWorkday = { state: "OPEN" | "CLOSED" } | null;

export type CheckInPlan =
  | { ok: true; kind: "OPEN_NEW" | "REOPEN" | "RETURN" }
  | { ok: false; error: "alreadyIn" | "needReopenConfirm" };

/**
 * «Я пришёл».
 * - нет дня → открыть новый (считается опоздание);
 * - день закрыт «концом дня» → открыть тот же день заново, только с подтверждением;
 * - статус OUT → вернулся в офис;
 * - уже в офисе → ошибка.
 */
export function planCheckIn(
  status: Status,
  today: TodayWorkday,
  confirmReopen = false,
): CheckInPlan {
  if (status === "IN") return { ok: false, error: "alreadyIn" };
  if (status === "OUT" && today?.state === "OPEN")
    return { ok: true, kind: "RETURN" };
  if (!today) return { ok: true, kind: "OPEN_NEW" };
  if (today.state === "OPEN") return { ok: true, kind: "RETURN" };
  return confirmReopen
    ? { ok: true, kind: "REOPEN" }
    : { ok: false, error: "needReopenConfirm" };
}

export type CheckOutPlan =
  | { ok: true; status: Status; closesDay: boolean }
  | { ok: false; error: "notCheckedIn" | "alreadyOut" | "needRequest" };

/**
 * «Вышел» с причиной. «Конец дня» можно выбрать и из OUT.
 * Без прихода выйти нельзя.
 */
export function planCheckOut(
  status: Status,
  today: TodayWorkday,
  reason: OutReason,
  hasRequest = false,
): CheckOutPlan {
  if (status === "OFF" || today?.state !== "OPEN")
    return { ok: false, error: "notCheckedIn" };
  if (reason === "END_OF_DAY")
    return { ok: true, status: "OFF", closesDay: true };
  if (status === "OUT") return { ok: false, error: "alreadyOut" };
  if (reason === "TASK" && !hasRequest)
    return { ok: false, error: "needRequest" };
  return { ok: true, status: "OUT", closesDay: false };
}
