import { createHash, timingSafeEqual } from "node:crypto";

/** Ключ слишком короткий или не задан — вход по нему закрыт. */
export const MIN_KEY_LENGTH = 16;

/**
 * Проверка заголовка `Authorization: Bearer <ключ>` без утечки по времени.
 * `expected` — ключ из .env.local.
 */
export function bearerMatches(req: Request, expected: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!m) return false;
  const a = createHash("sha256").update(m[1]).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
