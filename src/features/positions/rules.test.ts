import { describe, expect, it } from "vitest";
import { checkReport } from "./rules";

const now = new Date("2026-12-21T10:00:00Z");
const indoor = { kind: "INDOOR" as const, employeeId: "e1", x: 0.5, y: 0.5 };
const outdoor = {
  kind: "OUTDOOR" as const,
  employeeId: "e1",
  lat: 41.3,
  lng: 69.2,
};
const open = (status: "IN" | "OUT" | "OFF") => ({
  workdayOpen: true,
  status,
  isActive: true,
});

describe("checkReport", () => {
  it("до прихода и после конца дня ничего не записываем", () => {
    expect(
      checkReport(
        outdoor,
        { workdayOpen: false, status: "OFF", isActive: true },
        { now },
      ),
    ).toBe("notCheckedIn");
    expect(
      checkReport(
        indoor,
        { workdayOpen: false, status: "OFF", isActive: true },
        { now },
      ),
    ).toBe("notCheckedIn");
  });
  it("в офисе — только точки на плане", () => {
    expect(checkReport(indoor, open("IN"), { now })).toBeNull();
    expect(checkReport(outdoor, open("IN"), { now })).toBe("outdoorNeedsOut");
  });
  it("вне офиса — только точки в городе", () => {
    expect(checkReport(outdoor, open("OUT"), { now })).toBeNull();
    expect(checkReport(indoor, open("OUT"), { now })).toBe("indoorNeedsIn");
  });
  it("неизвестный или уволенный сотрудник", () => {
    expect(checkReport(indoor, null, { now })).toBe("unknownEmployee");
    expect(
      checkReport(indoor, { ...open("IN"), isActive: false }, { now }),
    ).toBe("unknownEmployee");
  });
  it("телефон присылает только своё положение", () => {
    expect(
      checkReport(outdoor, open("OUT"), { now, onlyEmployeeId: "e2" }),
    ).toBe("notYours");
  });
  it("слишком старая точка или точка из будущего", () => {
    expect(
      checkReport(
        { ...outdoor, at: new Date(now.getTime() - 11 * 60_000) },
        open("OUT"),
        { now },
      ),
    ).toBe("badTime");
    expect(
      checkReport(
        { ...outdoor, at: new Date(now.getTime() + 5 * 60_000) },
        open("OUT"),
        { now },
      ),
    ).toBe("badTime");
    expect(
      checkReport(
        { ...outdoor, at: new Date(now.getTime() - 5_000) },
        open("OUT"),
        { now },
      ),
    ).toBeNull();
  });
});
