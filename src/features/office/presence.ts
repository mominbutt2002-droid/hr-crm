// Мини-карта офиса на главной админа: кто сейчас в офисе и где именно.
// Чистая функция без базы — легко проверить тестами.
import type { ZoneType } from "@/db/schema";
import type { LiveSnapshot } from "@/features/positions/service";
import { pointInRect } from "./geometry";

export type PresenceDot = {
  id: string;
  name: string;
  avatarSeed: string | null;
  /** Где точка на плане, доли 0…1. */
  x: number;
  y: number;
  /** Номер места — если сотрудник сидит на своём месте. */
  deskCode: string | null;
  /** Зона, в которой точка (если есть). */
  zone: { type: ZoneType; label: string | null } | null;
  /** Время последней отметки прихода или ухода, ISO. */
  lastMarkAt: string | null;
};

export type OfficePresence = { at: string; dots: PresenceDot[] };

/**
 * Только сотрудники в статусе «в офисе» с открытым днём (снимок уже отфильтрован
 * по открытому дню). Вне офиса и не на работе — не показываем.
 * Точка: положение от датчика или имитации внутри офиса, иначе — своё место.
 * Сотрудник без места и без положения на плане не рисуется: ставить точку некуда.
 */
export function buildPresence(snap: LiveSnapshot): OfficePresence {
  const dots: PresenceDot[] = [];
  for (const p of snap.people) {
    if (p.status !== "IN") continue;
    const indoor = p.position?.kind === "INDOOR" ? p.position : null;
    const at = indoor ?? p.desk;
    if (!at) continue;
    const zone =
      (indoor?.zoneId && snap.zones.find((z) => z.id === indoor.zoneId)) ||
      snap.zones
        .filter((z) => pointInRect(at, z))
        .sort((a, b) => a.w * a.h - b.w * b.h)[0];
    // «На месте», если точки от датчика нет или она в пределах ~3% плана от стола
    const atDesk =
      !!p.desk &&
      (!indoor || Math.hypot(indoor.x - p.desk.x, indoor.y - p.desk.y) < 0.03);
    dots.push({
      id: p.id,
      name: p.name,
      avatarSeed: p.avatarSeed,
      x: at.x,
      y: at.y,
      deskCode: atDesk ? (p.desk?.code ?? null) : null,
      zone: zone ? { type: zone.type, label: zone.label } : null,
      lastMarkAt: p.lastMarkAt,
    });
  }
  dots.sort((a, b) => a.name.localeCompare(b.name));
  return { at: snap.at, dots };
}
