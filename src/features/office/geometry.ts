// Геометрия плана офиса. Все координаты — доли от ширины/высоты плана (0…1),
// поэтому места и зоны остаются на своих местах при любом размере картинки.
import type { ZoneType } from "@/db/schema";

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** Минимальный размер зоны (доля стороны плана). */
export const MIN_ZONE = 0.03;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Точка экрана → доли внутри прямоугольника элемента плана. */
export function toFraction(
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
): Point {
  return {
    x: clamp01((clientX - box.left) / box.width),
    y: clamp01((clientY - box.top) / box.height),
  };
}

/** Прямоугольник по двум углам (в любом порядке), обрезанный по плану. */
export function rectFromPoints(a: Point, b: Point): Rect {
  const x1 = clamp01(Math.min(a.x, b.x));
  const y1 = clamp01(Math.min(a.y, b.y));
  const x2 = clamp01(Math.max(a.x, b.x));
  const y2 = clamp01(Math.max(a.y, b.y));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Сдвиг прямоугольника без выхода за границы плана. */
export function moveRect(r: Rect, dx: number, dy: number): Rect {
  return {
    ...r,
    x: Math.min(1 - r.w, Math.max(0, r.x + dx)),
    y: Math.min(1 - r.h, Math.max(0, r.y + dy)),
  };
}

/** Изменение размера за правый нижний угол. */
export function resizeRect(r: Rect, dw: number, dh: number): Rect {
  return {
    ...r,
    w: Math.min(1 - r.x, Math.max(MIN_ZONE, r.w + dw)),
    h: Math.min(1 - r.y, Math.max(MIN_ZONE, r.h + dh)),
  };
}

export function isValidZone(r: Rect) {
  return r.w >= MIN_ZONE && r.h >= MIN_ZONE;
}

export function pointInRect(p: Point, r: Rect) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function rectsOverlap(a: Rect, b: Rect) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/** «01», «02»… — следующий свободный номер места. */
export function nextDeskCode(codes: string[]): string {
  const used = new Set(codes);
  for (let n = 1; ; n++) {
    const c = String(n).padStart(2, "0");
    if (!used.has(c)) return c;
  }
}

/** «ПК-01» для места «01». */
export const pcFor = (code: string) => `ПК-${code}`;

/** Соотношение сторон сгенерированного плана (без картинки). */
export const GENERATED_ASPECT = { w: 1600, h: 1000 };

// ─── Случайный план ─────────────────────────────────────────

/** Предсказуемый генератор случайных чисел (mulberry32): один seed — один план. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Делит отрезок длиной `total` на `n` частей случайной ширины (не меньше min). */
function splitRandom(
  total: number,
  n: number,
  min: number,
  rand: () => number,
) {
  const weights = Array.from({ length: n }, () => 0.6 + rand());
  const sum = weights.reduce((a, b) => a + b, 0);
  const free = total - min * n;
  return weights.map((w) => min + (free * w) / sum);
}

export type GeneratedPlan = {
  zones: (Rect & { type: ZoneType })[];
  desks: (Point & { code: string; pcNumber: string })[];
};

/**
 * Случайный план офиса: сверху и снизу — комнаты (кухня, переговорная и т.д.),
 * посередине — опенспейс с рабочими местами рядами.
 */
export function generateRandomPlan(
  seed: number,
  deskCount = 11,
): GeneratedPlan {
  const rand = rng(seed);
  const M = 0.03; // отступ от стен
  const GAP = 0.012; // зазор между комнатами

  const rooms = shuffle(
    [
      "KITCHEN",
      "MEETING",
      "WC",
      "LOUNGE",
      "MANAGER",
      "SERVER",
      "PHONE_BOOTH",
      "STORAGE",
      "WARDROBE",
    ] as ZoneType[],
    rand,
  );
  const topCount = 3 + Math.floor(rand() * 2); // 3–4 комнаты сверху
  const bottomCount = 2 + Math.floor(rand() * 2); // 2–3 комнаты снизу + ресепшн
  const topTypes = rooms.slice(0, topCount);
  const bottomTypes = [
    "RECEPTION" as ZoneType,
    ...rooms.slice(topCount, topCount + bottomCount),
  ];

  const topH = 0.22 + rand() * 0.06;
  const bottomH = 0.2 + rand() * 0.05;
  const zones: GeneratedPlan["zones"] = [];

  const row = (types: ZoneType[], y: number, h: number) => {
    const width = 1 - 2 * M - GAP * (types.length - 1);
    const widths = splitRandom(width, types.length, 0.12, rand);
    let x = M;
    types.forEach((type, i) => {
      zones.push({ type, x, y, w: widths[i], h });
      x += widths[i] + GAP;
    });
  };
  row(topTypes, M, topH);
  row(shuffle(bottomTypes, rand), 1 - M - bottomH, bottomH);

  // Опенспейс между рядами комнат
  const open: Rect = {
    x: M,
    y: M + topH + GAP * 2,
    w: 1 - 2 * M,
    h: 1 - 2 * M - topH - bottomH - GAP * 4,
  };
  zones.push({ type: "OPENSPACE", ...open });

  // Места рядами: 2 ряда, во втором на одно меньше при нечётном числе
  const rows = 2;
  const perRow = Math.ceil(deskCount / rows);
  const desks: GeneratedPlan["desks"] = [];
  const padX = open.w * 0.08;
  const stepX = (open.w - 2 * padX) / Math.max(1, perRow - 1);
  for (let i = 0; i < deskCount; i++) {
    const r = Math.floor(i / perRow);
    const c = i % perRow;
    const code = String(i + 1).padStart(2, "0");
    desks.push({
      code,
      pcNumber: pcFor(code),
      x: open.x + padX + c * stepX,
      y: open.y + open.h * (r === 0 ? 0.3 : 0.72),
    });
  }
  return { zones, desks };
}
