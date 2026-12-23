import { describe, expect, it } from "vitest";
import {
  calcLateness,
  distanceM,
  isWorkingDay,
  localDateKey,
  localTimeOn,
  type WorkdaySettings,
} from "./time";

const s: WorkdaySettings = {
  workdayStart: "09:00",
  lateGraceMinutes: 5,
  workDays: [1, 2, 3, 4, 5],
  timezone: "Asia/Tashkent",
  holidays: ["2027-03-22"],
};
// 2026-12-21 — понедельник. Ташкент = UTC+5.
const at = (hms: string, date = "2026-12-21") =>
  new Date(`${date}T${hms}+05:00`);

describe("calcLateness — таблица из SPEC", () => {
  it.each([
    ["08:47:10", false, 0],
    ["09:00:00", false, 0],
    ["09:05:00", false, 0],
    ["09:05:00.999", false, 0],
    ["09:05:01", true, 5],
    ["09:12:00", true, 12],
    ["09:12:30", true, 12],
    ["10:40:00", true, 100],
  ] as const)("%s → опоздание %s, %i мин", (t, late, min) => {
    const r = calcLateness(at(t), s);
    expect(r.isLate).toBe(late);
    expect(r.lateMinutes).toBe(min);
  });

  it("суббота — не считается", () => {
    expect(calcLateness(at("11:00:00", "2026-12-26"), s)).toEqual({
      isLate: false,
      lateMinutes: 0,
      workingDay: false,
    });
  });

  it("праздник — не считается", () => {
    expect(calcLateness(at("11:00:00", "2027-03-22"), s).isLate).toBe(false);
  });

  it("берёт настройки, а не зашитое 09:00", () => {
    const r = calcLateness(at("10:15:00"), {
      ...s,
      workdayStart: "10:00",
      lateGraceMinutes: 15,
    });
    expect(r.isLate).toBe(false);
    expect(
      calcLateness(at("10:15:01"), {
        ...s,
        workdayStart: "10:00",
        lateGraceMinutes: 15,
      }).lateMinutes,
    ).toBe(15);
  });
});

describe("местная дата и время", () => {
  it("после 19:00 UTC в Ташкенте уже следующий день", () => {
    expect(localDateKey(new Date("2026-12-21T19:30:00Z"))).toBe("2026-12-22");
    expect(localDateKey(new Date("2026-12-21T18:59:59Z"))).toBe("2026-12-21");
  });
  it("09:00 по Ташкенту = 04:00 UTC", () => {
    expect(localTimeOn("2026-12-21", "09:00").toISOString()).toBe(
      "2026-12-21T04:00:00.000Z",
    );
  });
  it("выходные и будни", () => {
    expect(isWorkingDay("2026-12-21", s)).toBe(true);
    expect(isWorkingDay("2026-12-27", s)).toBe(false);
  });
});

describe("distanceM", () => {
  it("та же точка — 0", () => {
    expect(distanceM({ lat: 41.3, lng: 69.2 }, { lat: 41.3, lng: 69.2 })).toBe(
      0,
    );
  });
  it("0.001° широты ≈ 111 м", () => {
    expect(
      distanceM({ lat: 41.3, lng: 69.2 }, { lat: 41.301, lng: 69.2 }),
    ).toBeCloseTo(111.2, 0);
  });
});
