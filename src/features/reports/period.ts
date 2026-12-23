// Период отчёта: проверка дат из формы и адреса.
import { z } from "zod";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "badDate");
export const MAX_REPORT_DAYS = 366;

export const periodSchema = z
  .object({ from: dateKey, to: dateKey })
  .refine((p) => p.from <= p.to, "periodReversed")
  .refine(
    (p) =>
      (Date.parse(`${p.to}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) /
        86_400_000 <
      MAX_REPORT_DAYS,
    "periodTooLong",
  );

export type Period = z.infer<typeof periodSchema>;

/** Дни периода по порядку (YYYY-MM-DD). */
export function addDays(key: string, n: number) {
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** Готовые периоды для кнопок: сегодня, неделя (с понедельника), месяц, прошлый месяц. */
export function presetPeriods(
  today: string,
): Record<"today" | "week" | "month" | "lastMonth", Period> {
  const d = new Date(`${today}T00:00:00Z`);
  const dow = d.getUTCDay() || 7;
  const monthStart = `${today.slice(0, 8)}01`;
  const lastMonthEnd = addDays(monthStart, -1);
  return {
    today: { from: today, to: today },
    week: { from: addDays(today, 1 - dow), to: today },
    month: { from: monthStart, to: today },
    lastMonth: { from: `${lastMonthEnd.slice(0, 8)}01`, to: lastMonthEnd },
  };
}
