// Расчёт рабочего времени за день по отметкам. Чистые функции — покрыты тестами (compute.test.ts).
import type { OutReason } from "@/db/schema";

export type DayEvent = {
  type: "IN" | "OUT";
  reason: OutReason | null;
  at: Date;
  source: "WEB" | "ADMIN" | "AUTO";
};

export type DayTotals = {
  arrival: Date | null; // первый приход
  departure: Date | null; // уход с причиной «конец дня» (последний); null — не отмечен или день не закрыт
  inOfficeMs: number;
  outMs: number; // вне офиса: обед + заявки + личное
  outByReason: Record<Exclude<OutReason, "END_OF_DAY">, number>;
  noCheckout: boolean; // день закрыт автоматически в 23:59
  stillOpen: boolean; // день ещё идёт
};

/**
 * Интервалы между отметками:
 * - после «Пришёл» — время в офисе;
 * - после «Вышел» (обед, заявка, личное) — время вне офиса;
 * - после «Конец дня» — не считается.
 * Если уход не отмечен и день закрыт автоматически, время после последней настоящей
 * отметки не считается. Если день ещё открыт, время считается до `now`.
 */
export function computeDay(
  events: DayEvent[],
  opts: { now?: Date; open?: boolean } = {},
): DayTotals {
  const evs = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  const totals: DayTotals = {
    arrival: evs.find((e) => e.type === "IN")?.at ?? null,
    departure: null,
    inOfficeMs: 0,
    outMs: 0,
    outByReason: { LUNCH: 0, TASK: 0, PERSONAL: 0 },
    noCheckout: false,
    stillOpen: !!opts.open,
  };

  const add = (from: DayEvent, toMs: number) => {
    const ms = Math.max(0, toMs - from.at.getTime());
    if (from.type === "IN") totals.inOfficeMs += ms;
    else if (from.reason && from.reason !== "END_OF_DAY") {
      totals.outMs += ms;
      totals.outByReason[from.reason] += ms;
    }
  };

  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    const next = evs[i + 1];
    if (e.type === "OUT" && e.reason === "END_OF_DAY") {
      if (e.source === "AUTO") totals.noCheckout = true;
      else totals.departure = e.at;
      continue;
    }
    if (next) {
      // Автоматическое закрытие в 23:59 — не настоящая отметка: этот интервал не считаем
      if (
        !(
          next.type === "OUT" &&
          next.reason === "END_OF_DAY" &&
          next.source === "AUTO"
        )
      )
        add(e, next.at.getTime());
    } else if (opts.open && opts.now) {
      add(e, opts.now.getTime());
    }
  }
  // Повторный приход после «конца дня» — уход больше не последний
  const last = evs.at(-1);
  if (
    last &&
    !(
      last.type === "OUT" &&
      last.reason === "END_OF_DAY" &&
      last.source !== "AUTO"
    )
  )
    totals.departure = null;
  return totals;
}

/** Миллисекунды → «7 ч 48 мин» для проверки и подписей. */
export function formatHM(ms: number) {
  const totalMin = Math.round(ms / 60_000);
  return { hours: Math.floor(totalMin / 60), minutes: totalMin % 60 };
}

/** Миллисекунды → доля суток (так Excel хранит длительность с форматом [h]:mm). */
export function msToExcelDuration(ms: number) {
  return Math.round(ms / 60_000) / 1440;
}
