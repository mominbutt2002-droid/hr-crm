import { describe, expect, it } from "vitest";
import {
  computeDay,
  type DayEvent,
  formatHM,
  msToExcelDuration,
} from "./compute";

const at = (hm: string) => new Date(`2026-12-21T${hm}:00+05:00`);
const ev = (
  type: "IN" | "OUT",
  hm: string,
  reason: DayEvent["reason"] = null,
  source: DayEvent["source"] = "WEB",
): DayEvent => ({
  type,
  reason,
  at: at(hm),
  source,
});

describe("computeDay — пример из задачи", () => {
  // Приход 9:12, обед 13:00–14:00, уход 18:00
  const day = computeDay([
    ev("IN", "09:12"),
    ev("OUT", "13:00", "LUNCH"),
    ev("IN", "14:00"),
    ev("OUT", "18:00", "END_OF_DAY"),
  ]);
  it("в офисе 7 ч 48 мин", () =>
    expect(formatHM(day.inOfficeMs)).toEqual({ hours: 7, minutes: 48 }));
  it("вне офиса 1 ч", () =>
    expect(formatHM(day.outMs)).toEqual({ hours: 1, minutes: 0 }));
  it("приход и уход", () => {
    expect(day.arrival).toEqual(at("09:12"));
    expect(day.departure).toEqual(at("18:00"));
  });
  it("обед учтён как обед", () =>
    expect(day.outByReason.LUNCH).toBe(3_600_000));
  it("в Excel — доли суток для формата [h]:mm", () => {
    expect(msToExcelDuration(day.inOfficeMs) * 24 * 60).toBeCloseTo(468); // 7*60+48
    expect(msToExcelDuration(day.outMs) * 24).toBeCloseTo(1);
  });
});

describe("computeDay — особые случаи", () => {
  it("выезд на заявку и конец дня вне офиса", () => {
    const d = computeDay([
      ev("IN", "09:00"),
      ev("OUT", "15:00", "TASK"),
      ev("OUT", "17:30", "END_OF_DAY"),
    ]);
    expect(formatHM(d.inOfficeMs)).toEqual({ hours: 6, minutes: 0 });
    expect(formatHM(d.outMs)).toEqual({ hours: 2, minutes: 30 });
    expect(d.outByReason.TASK).toBe(2.5 * 3_600_000);
  });
  it("уход не отмечен: время после последней отметки не считается", () => {
    const d = computeDay([
      ev("IN", "09:00"),
      ev("OUT", "13:00", "LUNCH"),
      ev("IN", "14:00"),
      ev("OUT", "23:59", "END_OF_DAY", "AUTO"),
    ]);
    expect(formatHM(d.inOfficeMs)).toEqual({ hours: 4, minutes: 0 });
    expect(formatHM(d.outMs)).toEqual({ hours: 1, minutes: 0 });
    expect(d.noCheckout).toBe(true);
    expect(d.departure).toBeNull();
  });
  it("день ещё идёт — считаем до текущего момента", () => {
    const d = computeDay([ev("IN", "09:00")], { open: true, now: at("11:30") });
    expect(formatHM(d.inOfficeMs)).toEqual({ hours: 2, minutes: 30 });
    expect(d.departure).toBeNull();
    expect(d.stillOpen).toBe(true);
  });
  it("повторный приход после конца дня", () => {
    const d = computeDay([
      ev("IN", "09:00"),
      ev("OUT", "17:00", "END_OF_DAY"),
      ev("IN", "19:00"),
      ev("OUT", "20:00", "END_OF_DAY"),
    ]);
    expect(formatHM(d.inOfficeMs)).toEqual({ hours: 9, minutes: 0 });
    expect(d.departure).toEqual(at("20:00"));
  });
  it("порядок событий не важен", () => {
    const d = computeDay([ev("OUT", "18:00", "END_OF_DAY"), ev("IN", "09:12")]);
    expect(formatHM(d.inOfficeMs)).toEqual({ hours: 8, minutes: 48 });
  });
  it("нет событий", () => {
    const d = computeDay([]);
    expect(d.inOfficeMs + d.outMs).toBe(0);
    expect(d.arrival).toBeNull();
  });
});
