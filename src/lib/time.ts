// Время и опоздания. Чистые функции — покрыты тестами (time.test.ts).
// Храним всё в UTC, считаем и показываем по часовому поясу офиса (Asia/Tashkent).
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

export const DEFAULT_TZ = "Asia/Tashkent";

export type WorkdaySettings = {
  workdayStart: string; // "09:00"
  lateGraceMinutes: number; // 5
  workDays: number[]; // 1 = понедельник … 7 = воскресенье
  timezone: string;
  holidays: string[]; // местные даты YYYY-MM-DD
};

/** Местная дата YYYY-MM-DD для момента времени. */
export function localDateKey(at: Date, tz = DEFAULT_TZ): string {
  return format(new TZDate(at.getTime(), tz), "yyyy-MM-dd");
}

/** Момент «дата + ЧЧ:ММ» по местному времени → Date (UTC). */
export function localTimeOn(
  dateKey: string,
  hhmm: string,
  tz = DEFAULT_TZ,
): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh, mm, 0, 0, tz).getTime());
}

/** Рабочий ли это день: не выходной по графику и не праздник. */
export function isWorkingDay(
  dateKey: string,
  s: Pick<WorkdaySettings, "workDays" | "holidays" | "timezone">,
): boolean {
  if (s.holidays.includes(dateKey)) return false;
  const noon = localTimeOn(dateKey, "12:00", s.timezone);
  const dow = new TZDate(noon.getTime(), s.timezone).getDay() || 7; // 1…7
  return s.workDays.includes(dow);
}

/** Граница опоздания: дата + начало дня + запас (по умолчанию 09:05:00). */
export function lateDeadline(
  dateKey: string,
  s: Pick<WorkdaySettings, "workdayStart" | "lateGraceMinutes" | "timezone">,
): Date {
  const start = localTimeOn(dateKey, s.workdayStart, s.timezone);
  return new Date(start.getTime() + s.lateGraceMinutes * 60_000);
}

export type Lateness = {
  isLate: boolean;
  lateMinutes: number;
  workingDay: boolean;
};

/**
 * Опоздание по первому приходу за день.
 * До 09:05:00 включительно — вовремя; позже — опоздание, минуты считаются от 09:00.
 */
export function calcLateness(arrival: Date, s: WorkdaySettings): Lateness {
  const dateKey = localDateKey(arrival, s.timezone);
  const workingDay = isWorkingDay(dateKey, s);
  if (!workingDay) return { isLate: false, lateMinutes: 0, workingDay };
  // Сравниваем с точностью до секунды: 09:05:00.999 на часах — это ещё 09:05:00
  const arrivalSec = Math.floor(arrival.getTime() / 1000) * 1000;
  if (arrivalSec <= lateDeadline(dateKey, s).getTime())
    return { isLate: false, lateMinutes: 0, workingDay };
  const start = localTimeOn(dateKey, s.workdayStart, s.timezone);
  return {
    isLate: true,
    lateMinutes: Math.floor((arrival.getTime() - start.getTime()) / 60_000),
    workingDay,
  };
}

/** Расстояние между двумя точками в метрах (формула гаверсинусов). */
export function distanceM(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
