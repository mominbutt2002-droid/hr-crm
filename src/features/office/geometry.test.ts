import { describe, expect, it } from "vitest";
import {
  generateRandomPlan,
  isValidZone,
  moveRect,
  nextDeskCode,
  pointInRect,
  rectFromPoints,
  rectsOverlap,
  resizeRect,
  toFraction,
} from "./geometry";

describe("координаты в долях", () => {
  it("одна и та же доля на разных размерах картинки", () => {
    const small = toFraction(150, 100, {
      left: 50,
      top: 50,
      width: 400,
      height: 200,
    });
    const big = toFraction(450, 250, {
      left: 50,
      top: 50,
      width: 1600,
      height: 800,
    });
    expect(small).toEqual({ x: 0.25, y: 0.25 });
    expect(big).toEqual({ x: 0.25, y: 0.25 });
  });
  it("клик за краем прижимается к границе", () => {
    expect(
      toFraction(-10, 999, { left: 0, top: 0, width: 100, height: 100 }),
    ).toEqual({ x: 0, y: 1 });
  });
});

describe("прямоугольники", () => {
  it("строится из углов в любом порядке", () => {
    const r = rectFromPoints({ x: 0.6, y: 0.5 }, { x: 0.2, y: 0.1 });
    expect(r.x).toBeCloseTo(0.2);
    expect(r.y).toBeCloseTo(0.1);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.h).toBeCloseTo(0.4);
  });
  it("не выезжает за план при сдвиге", () => {
    const r = moveRect({ x: 0.8, y: 0.8, w: 0.3, h: 0.1 }, 0.5, 0.5);
    expect(r.x).toBeCloseTo(0.7);
    expect(r.y).toBeCloseTo(0.9);
  });
  it("не меньше минимума при уменьшении", () => {
    const r = resizeRect({ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, -1, -1);
    expect(isValidZone(r)).toBe(true);
  });
  it("слишком маленькая зона не годится", () => {
    expect(isValidZone({ x: 0, y: 0, w: 0.01, h: 0.5 })).toBe(false);
  });
});

describe("номер места", () => {
  it("занимает первый свободный", () => {
    expect(nextDeskCode([])).toBe("01");
    expect(nextDeskCode(["01", "03"])).toBe("02");
  });
});

describe("случайный план", () => {
  for (const seed of [1, 42, 2026, 777]) {
    it(`seed ${seed}: 11 мест в опенспейсе, зоны не пересекаются`, () => {
      const p = generateRandomPlan(seed);
      expect(p.desks).toHaveLength(11);
      expect(new Set(p.desks.map((d) => d.code)).size).toBe(11);
      expect(p.desks[0]).toMatchObject({ code: "01", pcNumber: "ПК-01" });
      const open = p.zones.find((z) => z.type === "OPENSPACE");
      expect(open).toBeDefined();
      for (const d of p.desks)
        expect(pointInRect(d, open as NonNullable<typeof open>)).toBe(true);
      expect(p.zones.some((z) => z.type === "RECEPTION")).toBe(true);
      expect(p.zones.length).toBeGreaterThanOrEqual(6);
      for (const z of p.zones) {
        expect(z.x).toBeGreaterThanOrEqual(0);
        expect(z.y).toBeGreaterThanOrEqual(0);
        expect(z.x + z.w).toBeLessThanOrEqual(1);
        expect(z.y + z.h).toBeLessThanOrEqual(1);
      }
      for (let i = 0; i < p.zones.length; i++)
        for (let j = i + 1; j < p.zones.length; j++)
          expect(rectsOverlap(p.zones[i], p.zones[j])).toBe(false);
    });
  }
  it("один seed — один и тот же план", () => {
    expect(generateRandomPlan(5)).toEqual(generateRandomPlan(5));
  });
});
