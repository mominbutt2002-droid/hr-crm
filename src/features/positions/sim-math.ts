// Математика имитации движения. Чистые функции — покрыты тестами (sim-math.test.ts).
import type { Point, Rect } from "@/features/office/geometry";

export type LatLng = { lat: number; lng: number };

const M_PER_DEG_LAT = 111_320;

/** Шаг по плану офиса к цели, не дальше `step` (в долях). */
export function stepToward(
  from: Point,
  to: Point,
  step: number,
): { point: Point; arrived: boolean } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d <= step) return { point: { ...to }, arrived: true };
  return {
    point: { x: from.x + (dx / d) * step, y: from.y + (dy / d) * step },
    arrived: false,
  };
}

/** Сдвиг точки на `meters` по направлению `bearingRad` (0 — на север). */
export function offsetMeters(
  p: LatLng,
  meters: number,
  bearingRad: number,
): LatLng {
  const dLat = (meters * Math.cos(bearingRad)) / M_PER_DEG_LAT;
  const dLng =
    (meters * Math.sin(bearingRad)) /
    (M_PER_DEG_LAT * Math.cos((p.lat * Math.PI) / 180));
  return { lat: p.lat + dLat, lng: p.lng + dLng };
}

/** Расстояние (м) и направление от a к b — для малых расстояний в городе. */
export function vectorMeters(
  a: LatLng,
  b: LatLng,
): { meters: number; bearing: number } {
  const north = (b.lat - a.lat) * M_PER_DEG_LAT;
  const east =
    (b.lng - a.lng) * M_PER_DEG_LAT * Math.cos((a.lat * Math.PI) / 180);
  return { meters: Math.hypot(north, east), bearing: Math.atan2(east, north) };
}

/** Шаг по городу к цели, не дальше `meters`. */
export function geoStepToward(
  from: LatLng,
  to: LatLng,
  meters: number,
): { point: LatLng; arrived: boolean } {
  const v = vectorMeters(from, to);
  if (v.meters <= meters) return { point: { ...to }, arrived: true };
  return { point: offsetMeters(from, meters, v.bearing), arrived: false };
}

/**
 * Прогулка: направление плавно меняется, а если отошли от центра дальше `radiusM`,
 * сотрудник разворачивается обратно.
 */
export function wanderStep(
  from: LatLng,
  heading: number,
  meters: number,
  home: LatLng,
  radiusM: number,
  random: () => number,
): { point: LatLng; heading: number } {
  let h = heading + (random() - 0.5) * 1.2;
  const back = vectorMeters(from, home);
  if (back.meters > radiusM) h = back.bearing + (random() - 0.5) * 0.6;
  return { point: offsetMeters(from, meters, h), heading: h };
}

/** Случайная точка внутри комнаты с отступом от стен. */
export function randomPointIn(r: Rect, random: () => number, pad = 0.2): Point {
  return {
    x: r.x + r.w * (pad + random() * (1 - 2 * pad)),
    y: r.y + r.h * (pad + random() * (1 - 2 * pad)),
  };
}

/** Офисный сотрудник: сидит → идёт в комнату → побыл там → возвращается. */
export type IndoorAgent = {
  pos: Point;
  desk: Point;
  phase: "SITTING" | "WALKING" | "VISITING" | "RETURNING";
  target: Point | null;
  wait: number; // сколько шагов ещё ждать
};

export function indoorTick(
  a: IndoorAgent,
  rooms: Rect[],
  random: () => number,
  step = 0.05,
): IndoorAgent {
  switch (a.phase) {
    case "SITTING": {
      if (a.wait > 0 || rooms.length === 0) return { ...a, wait: a.wait - 1 };
      const room = rooms[Math.floor(random() * rooms.length)];
      return { ...a, phase: "WALKING", target: randomPointIn(room, random) };
    }
    case "WALKING": {
      const s = stepToward(a.pos, a.target ?? a.desk, step);
      return s.arrived
        ? {
            ...a,
            pos: s.point,
            phase: "VISITING",
            wait: 2 + Math.floor(random() * 5),
          }
        : { ...a, pos: s.point };
    }
    case "VISITING":
      if (a.wait > 0) return { ...a, wait: a.wait - 1 };
      return { ...a, phase: "RETURNING", target: a.desk };
    case "RETURNING": {
      const s = stepToward(a.pos, a.desk, step);
      return s.arrived
        ? {
            ...a,
            pos: s.point,
            phase: "SITTING",
            target: null,
            wait: 3 + Math.floor(random() * 8),
          }
        : { ...a, pos: s.point };
    }
  }
}
