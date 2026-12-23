import "server-only";
import { bearerMatches, MIN_KEY_LENGTH } from "@/lib/bearer";

/**
 * Ключ устройства (имитация, датчики): заголовок `Authorization: Bearer <POSITIONS_TOKEN>`.
 * Ключ хранится только в .env.local. Без ключа в настройках вход для устройств закрыт.
 */
export function isDeviceRequest(req: Request): boolean {
  const expected = process.env.POSITIONS_TOKEN;
  if (!expected || expected.length < MIN_KEY_LENGTH) return false;
  return bearerMatches(req, expected);
}
