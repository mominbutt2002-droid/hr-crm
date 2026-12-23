import { describe, expect, it } from "vitest";
import { rng } from "@/features/office/geometry";
import {
  geoStepToward,
  type IndoorAgent,
  indoorTick,
  stepToward,
  vectorMeters,
  wanderStep,
} from "./sim-math";

describe("stepToward", () => {
  it("шаг не длиннее заданного", () => {
    const r = stepToward({ x: 0, y: 0 }, { x: 1, y: 0 }, 0.1);
    expect(r.point.x).toBeCloseTo(0.1);
    expect(r.arrived).toBe(false);
  });
  it("последний шаг попадает точно в цель", () => {
    expect(stepToward({ x: 0.95, y: 0.5 }, { x: 1, y: 0.5 }, 0.1)).toEqual({
      point: { x: 1, y: 0.5 },
      arrived: true,
    });
  });
});

describe("город", () => {
  const office = { lat: 41.3111, lng: 69.2797 };
  const client = { lat: 41.3402, lng: 69.2871 };
  it("расстояние до клиента ~3.3 км", () => {
    expect(vectorMeters(office, client).meters).toBeGreaterThan(3200);
    expect(vectorMeters(office, client).meters).toBeLessThan(3400);
  });
  it("шаг к клиенту приближает ровно на шаг", () => {
    const before = vectorMeters(office, client).meters;
    const s = geoStepToward(office, client, 100);
    expect(before - vectorMeters(s.point, client).meters).toBeCloseTo(100, 0);
  });
  it("доезжает за конечное число шагов", () => {
    let p = office;
    let n = 0;
    for (; n < 100; n++) {
      const s = geoStepToward(p, client, 150);
      p = s.point;
      if (s.arrived) break;
    }
    expect(p).toEqual(client);
    expect(n).toBeLessThan(30);
  });
  it("прогулка не уходит далеко от центра", () => {
    const r = rng(7);
    let p = office;
    let h = 0;
    for (let i = 0; i < 500; i++)
      ({ point: p, heading: h } = wanderStep(p, h, 30, office, 400, r));
    expect(vectorMeters(p, office).meters).toBeLessThan(700);
  });
});

describe("indoorTick", () => {
  it("сотрудник уходит в комнату и возвращается на своё место", () => {
    const r = rng(3);
    const desk = { x: 0.3, y: 0.5 };
    const room = { x: 0.7, y: 0.1, w: 0.2, h: 0.2 };
    let a: IndoorAgent = {
      pos: desk,
      desk,
      phase: "SITTING",
      target: null,
      wait: 0,
    };
    const phases = new Set<string>();
    let visitedRoom = false;
    for (let i = 0; i < 200; i++) {
      a = indoorTick(a, [room], r);
      phases.add(a.phase);
      if (a.phase === "VISITING") {
        visitedRoom =
          a.pos.x >= room.x &&
          a.pos.x <= room.x + room.w &&
          a.pos.y >= room.y &&
          a.pos.y <= room.y + room.h;
      }
      expect(a.pos.x).toBeGreaterThanOrEqual(0);
      expect(a.pos.x).toBeLessThanOrEqual(1);
    }
    expect(visitedRoom).toBe(true);
    expect([...phases].sort()).toEqual([
      "RETURNING",
      "SITTING",
      "VISITING",
      "WALKING",
    ]);
  });
});
