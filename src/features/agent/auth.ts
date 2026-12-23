import "server-only";
import { bearerMatches, MIN_KEY_LENGTH } from "@/lib/bearer";

export type AgentAuth = "ok" | "notConfigured" | "denied";

/**
 * Ключ ИИ-агента: заголовок `Authorization: Bearer <MCP_TOKEN>`.
 * Ключ хранится только в .env.local. Пока он не задан, агента не пускаем никого.
 */
export function agentAuth(req: Request): AgentAuth {
  const expected = process.env.MCP_TOKEN;
  if (!expected || expected.length < MIN_KEY_LENGTH) return "notConfigured";
  return bearerMatches(req, expected) ? "ok" : "denied";
}
