import { describe, expect, it } from "vitest";
import {
  dueDateToUtc,
  isOverdue,
  nextRequestNumber,
  resolveStatus,
  utcToDueDate,
} from "./rules";

describe("resolveStatus", () => {
  it("новая + сотрудник → назначена", () => {
    expect(resolveStatus({ status: "NEW", assigneeId: "e1" })).toEqual({
      ok: true,
      status: "ASSIGNED",
      closed: false,
    });
  });
  it("назначена без сотрудника → новая", () => {
    expect(
      resolveStatus({ status: "ASSIGNED", assigneeId: null }),
    ).toMatchObject({
      ok: true,
      status: "NEW",
    });
  });
  it("в работе без сотрудника — ошибка", () => {
    expect(resolveStatus({ status: "IN_PROGRESS", assigneeId: null })).toEqual({
      ok: false,
      error: "needAssignee",
    });
  });
  it("выполнена без сотрудника — ошибка", () => {
    expect(resolveStatus({ status: "DONE", assigneeId: null }).ok).toBe(false);
  });
  it("выполнена с сотрудником закрывает заявку", () => {
    expect(resolveStatus({ status: "DONE", assigneeId: "e1" })).toEqual({
      ok: true,
      status: "DONE",
      closed: true,
    });
  });
  it("в работе с сотрудником не меняется", () => {
    expect(
      resolveStatus({ status: "IN_PROGRESS", assigneeId: "e1" }),
    ).toMatchObject({
      status: "IN_PROGRESS",
      closed: false,
    });
  });
});

describe("сроки", () => {
  it("срок — конец дня по Ташкенту", () => {
    expect(dueDateToUtc("2026-12-20")?.toISOString()).toBe(
      "2026-12-20T18:59:59.000Z",
    );
    expect(utcToDueDate(dueDateToUtc("2026-12-20"))).toBe("2026-12-20");
    expect(dueDateToUtc("20.12.2026")).toBeNull();
  });
  it("просрочка", () => {
    const due = dueDateToUtc("2026-12-20");
    expect(isOverdue(due, "ASSIGNED", new Date("2026-12-20T18:00:00Z"))).toBe(
      false,
    );
    expect(isOverdue(due, "ASSIGNED", new Date("2026-12-20T19:00:00Z"))).toBe(
      true,
    );
    expect(isOverdue(due, "DONE", new Date("2027-01-01T00:00:00Z"))).toBe(
      false,
    );
    expect(isOverdue(null, "NEW")).toBe(false);
  });
});

describe("nextRequestNumber", () => {
  it("нумерует по порядку", () => {
    expect(nextRequestNumber(null)).toBe("Z-0001");
    expect(nextRequestNumber("Z-0009")).toBe("Z-0010");
  });
});
