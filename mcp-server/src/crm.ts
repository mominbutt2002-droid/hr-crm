import { config } from "./config";
import { has, t } from "./i18n";

/** Ошибка, которую можно показать человеку как есть. */
export class UserError extends Error {}

type Params = Record<string, unknown>;

/** Параметры ошибки → значения для текста: списки через запятую, статусы — словами. */
function values(params: Params): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) out[k] = v.join(", ");
    else if (k === "status" && typeof v === "string" && has(`status.${v}`))
      out[k] = t(`status.${v}`);
    else if (typeof v === "number" || typeof v === "string") out[k] = v;
    else out[k] = t("mcp.out.dash");
  }
  return out;
}

export function errorText(code: string, params: Params = {}, status = 0) {
  const key = `mcp.errors.${code}`;
  return has(key) ? t(key, values(params)) : t("mcp.errors.http", { status });
}

/** Вызов инструмента CRM: POST /api/agent/<tool> с ключом. */
export async function callCrm<T>(tool: string, body: object = {}): Promise<T> {
  // Без ключа никуда не ходим
  if (!config.token) throw new UserError(t("mcp.errors.noKey"));

  let res: Response;
  try {
    res = await fetch(`${config.crmUrl}/api/agent/${tool}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError")
      throw new UserError(
        t("mcp.errors.timeout", { seconds: config.timeoutMs / 1000 }),
      );
    throw new UserError(t("mcp.errors.unreachable", { url: config.crmUrl }));
  }

  let json: { ok?: boolean; data?: T; error?: string; params?: Params };
  try {
    json = await res.json();
  } catch {
    throw new UserError(errorText("http", {}, res.status));
  }
  if (!json.ok)
    throw new UserError(
      errorText(json.error ?? "http", json.params, res.status),
    );
  return json.data as T;
}
