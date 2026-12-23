import { describe, expect, it } from "vitest";
import type { LivePerson, LiveSnapshot } from "@/features/positions/service";
import { buildPresence } from "./presence";

const person = (over: Partial<LivePerson>): LivePerson => ({
  id: "e1",
  name: "Тест Тестов",
  avatarSeed: null,
  status: "IN",
  desk: { x: 0.2, y: 0.2, code: "01" },
  position: null,
  outReason: null,
  target: null,
  trail: [],
  lastMarkAt: "2026-12-23T04:10:00.000Z",
  ...over,
});

const snap = (people: LivePerson[]): LiveSnapshot => ({
  at: "2026-12-23T08:00:00.000Z",
  office: { lat: 41.3, lng: 69.27, radiusM: 150 } as LiveSnapshot["office"],
  zones: [
    {
      id: "z1",
      type: "OPENSPACE",
      label: null,
      x: 0,
      y: 0,
      w: 0.5,
      h: 0.5,
    },
    {
      id: "z2",
      type: "MEETING",
      label: "Переговорная",
      x: 0.6,
      y: 0.6,
      w: 0.3,
      h: 0.3,
    },
  ],
  people,
});

describe("buildPresence", () => {
  it("показывает только тех, кто в офисе", () => {
    const r = buildPresence(
      snap([
        person({ id: "a", status: "IN" }),
        person({ id: "b", status: "OUT" }),
        person({ id: "c", status: "OFF" }),
      ]),
    );
    expect(r.dots.map((d) => d.id)).toEqual(["a"]);
  });

  it("без положения от датчика — точка на своём месте, с номером места и зоной", () => {
    const [d] = buildPresence(snap([person({})])).dots;
    expect(d).toMatchObject({
      x: 0.2,
      y: 0.2,
      deskCode: "01",
      zone: { type: "OPENSPACE" },
      lastMarkAt: "2026-12-23T04:10:00.000Z",
    });
  });

  it("ушёл со своего места в другую зону — показываем зону, а не место", () => {
    const [d] = buildPresence(
      snap([
        person({
          position: {
            kind: "INDOOR",
            x: 0.7,
            y: 0.7,
            zoneId: "z2",
            source: "SIMULATOR",
            at: "2026-12-23T07:59:58.000Z",
          },
        }),
      ]),
    ).dots;
    expect(d).toMatchObject({
      x: 0.7,
      y: 0.7,
      deskCode: null,
      zone: { label: "Переговорная" },
    });
  });

  it("без места и без положения на плане — не рисуем", () => {
    expect(buildPresence(snap([person({ desk: null })])).dots).toEqual([]);
  });

  it("не отдаёт координаты в городе", () => {
    const r = buildPresence(
      snap([
        person({
          status: "OUT",
          position: {
            kind: "OUTDOOR",
            lat: 41.3,
            lng: 69.2,
            source: "PHONE",
            at: "2026-12-23T07:59:58.000Z",
          },
        }),
      ]),
    );
    expect(JSON.stringify(r)).not.toContain("69.2");
  });
});
