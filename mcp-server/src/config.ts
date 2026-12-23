import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

/** Папка mcp-server (рядом с ней — корень проекта). */
export const SERVER_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const ROOT_DIR = path.resolve(SERVER_DIR, "..");

/**
 * Настройки берём из mcp-server/.env.local (в git не попадает).
 * Переменные, уже заданные снаружи, не перезаписываем.
 */
const envFile = path.join(SERVER_DIR, ".env.local");
if (existsSync(envFile)) {
  for (const [k, v] of Object.entries(parseEnv(readFileSync(envFile, "utf8"))))
    if (process.env[k] === undefined) process.env[k] = v;
}

export const config = {
  crmUrl: (process.env.CRM_URL || "http://localhost:3000").replace(/\/+$/, ""),
  token: (process.env.MCP_TOKEN ?? "").trim(),
  locale: process.env.MCP_LOCALE === "uz" ? "uz" : "ru",
  timeoutMs: 15_000,
} as const;
