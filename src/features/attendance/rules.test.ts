import { describe, expect, it } from "vitest";
import { planCheckIn, planCheckOut } from "./rules";

describe("planCheckIn", () => {
  it("первый приход за день открывает день", () => {
    expect(planCheckIn("OFF", null)).toEqual({ ok: true, kind: "OPEN_NEW" });
  });
  it("нельзя прийти, уже находясь в офисе", () => {
    expect(planCheckIn("IN", { state: "OPEN" })).toEqual({
      ok: false,
      error: "alreadyIn",
    });
  });
  it("возврат из OUT", () => {
    expect(planCheckIn("OUT", { state: "OPEN" })).toEqual({
      ok: true,
      kind: "RETURN",
    });
  });
  it("повторный приход после конца дня — только с подтверждением", () => {
    expect(planCheckIn("OFF", { state: "CLOSED" })).toEqual({
      ok: false,
      error: "needReopenConfirm",
    });
    expect(planCheckIn("OFF", { state: "CLOSED" }, true)).toEqual({
      ok: true,
      kind: "REOPEN",
    });
  });
});

describe("planCheckOut", () => {
  it("нельзя выйти, не придя", () => {
    expect(planCheckOut("OFF", null, "END_OF_DAY")).toEqual({
      ok: false,
      error: "notCheckedIn",
    });
    expect(planCheckOut("OFF", { state: "CLOSED" }, "END_OF_DAY")).toEqual({
      ok: false,
      error: "notCheckedIn",
    });
  });
  it("конец дня закрывает день", () => {
    expect(planCheckOut("IN", { state: "OPEN" }, "END_OF_DAY")).toEqual({
      ok: true,
      status: "OFF",
      closesDay: true,
    });
  });
  it("конец дня можно выбрать и из OUT", () => {
    expect(planCheckOut("OUT", { state: "OPEN" }, "END_OF_DAY")).toEqual({
      ok: true,
      status: "OFF",
      closesDay: true,
    });
  });
  it("обед → OUT, выезд без заявки — ошибка", () => {
    expect(planCheckOut("IN", { state: "OPEN" }, "LUNCH")).toEqual({
      ok: true,
      status: "OUT",
      closesDay: false,
    });
    expect(planCheckOut("IN", { state: "OPEN" }, "TASK")).toEqual({
      ok: false,
      error: "needRequest",
    });
    expect(planCheckOut("OUT", { state: "OPEN" }, "LUNCH")).toEqual({
      ok: false,
      error: "alreadyOut",
    });
  });
});
