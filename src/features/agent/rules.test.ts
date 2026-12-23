import { describe, expect, it } from "vitest";
import {
  type Candidate,
  findByName,
  matchesName,
  nameKey,
  parseRequestNumber,
  pickFreeEmployee,
  planAssign,
} from "./rules";

describe("поиск по имени", () => {
  it("кириллица и латиница дают один ключ", () => {
    expect(nameKey("Ахмедова")).toBe(nameKey("Akhmedova"));
    expect(nameKey("Ахмедова")).toBe(nameKey("Axmedova"));
    expect(nameKey("Шодиёр")).toBe(nameKey("Shodier"));
  });
  it("часть имени, без регистра, любые слова", () => {
    expect(matchesName("Мадина Азизова", "азиз")).toBe(true);
    expect(matchesName("Мадина Азизова", "Madina")).toBe(true);
    expect(matchesName("Мадина Азизова", "азизова мадина")).toBe(true);
    expect(matchesName("Мадина Азизова", "Тимур")).toBe(false);
    expect(matchesName("Мадина Азизова", "  ")).toBe(false);
  });
  it("точное совпадение важнее частичного", () => {
    const people = [{ name: "Али Валиев" }, { name: "Алишер Валиев" }];
    expect(findByName(people, "Валиев")).toHaveLength(2);
    expect(findByName(people, "Али Валиев")).toEqual([{ name: "Али Валиев" }]);
  });
});

describe("номер заявки", () => {
  it.each([
    ["Z-0007", "Z-0007"],
    ["z7", "Z-0007"],
    ["7", "Z-0007"],
    ["№ 12", "Z-0012"],
    ["З-3", "Z-0003"],
  ])("%s → %s", (input, out) => expect(parseRequestNumber(input)).toBe(out));
  it("мусор не принимаем", () => {
    expect(parseRequestNumber("abc")).toBeNull();
    expect(parseRequestNumber("")).toBeNull();
  });
});

const c = (p: Partial<Candidate> & { id: string }): Candidate => ({
  name: p.id,
  status: "IN",
  hasOpenDay: true,
  activeRequests: 0,
  statusSince: new Date("2026-12-19T04:00:00Z"),
  ...p,
});

describe("выбор свободного сотрудника", () => {
  it("берёт того, кто дольше в офисе без задачи", () => {
    const r = pickFreeEmployee([
      c({ id: "late", statusSince: new Date("2026-12-19T06:00:00Z") }),
      c({ id: "early", statusSince: new Date("2026-12-19T04:00:00Z") }),
      c({ id: "busy", activeRequests: 1, statusSince: new Date(0) }),
      c({ id: "out", status: "OUT", statusSince: new Date(0) }),
    ]);
    expect(r).toMatchObject({ ok: true, employee: { id: "early" } });
  });
  it("никого нет — понятная ошибка", () => {
    const r = pickFreeEmployee([
      c({ id: "a", status: "OUT" }),
      c({ id: "b", activeRequests: 2 }),
      c({ id: "c", status: "OFF", hasOpenDay: false }),
    ]);
    expect(r).toEqual({ ok: false, error: "noFreeEmployee" });
  });
  it("указанный сотрудник: не в офисе или занят", () => {
    const list = [
      c({ id: "a", status: "OUT" }),
      c({ id: "b", activeRequests: 1 }),
      c({ id: "d" }),
    ];
    expect(pickFreeEmployee(list, "a")).toMatchObject({
      ok: false,
      error: "notInOffice",
    });
    expect(pickFreeEmployee(list, "b")).toMatchObject({
      ok: false,
      error: "busy",
    });
    expect(pickFreeEmployee(list, "d")).toMatchObject({
      ok: true,
      employee: { id: "d" },
    });
  });
});

describe("назначение заявки", () => {
  it("новая → назначена", () => {
    expect(planAssign({ status: "NEW", assigneeId: null })).toEqual({
      ok: true,
      status: "ASSIGNED",
    });
  });
  it("выполненную нельзя", () => {
    expect(planAssign({ status: "DONE", assigneeId: "x" }, true)).toEqual({
      ok: false,
      error: "requestDone",
    });
  });
  it("уже назначенную — только с переназначением", () => {
    expect(planAssign({ status: "IN_PROGRESS", assigneeId: "x" })).toEqual({
      ok: false,
      error: "alreadyAssigned",
    });
    expect(
      planAssign({ status: "IN_PROGRESS", assigneeId: "x" }, true),
    ).toEqual({ ok: true, status: "ASSIGNED" });
  });
});
