import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { agentAuth } from "@/features/agent/auth";
import {
  AgentError,
  assignRequest,
  attendanceSummary,
  findEmployee,
  lateToday,
  whereIsEveryone,
} from "@/features/agent/service";
import { periodSchema } from "@/features/reports/period";

/**
 * Адрес для ИИ-агента (MCP-сервер в папке mcp-server): POST /api/agent/<инструмент>.
 * Только с ключом: `Authorization: Bearer <MCP_TOKEN>` из .env.local.
 * Ответ: { ok: true, data } или { ok: false, error: "<код>", params }.
 */
const tools = {
  where_is_everyone: {
    input: z.object({}),
    run: () => whereIsEveryone(),
    writes: false,
  },
  find_employee: {
    input: z.object({ query: z.string().trim().min(1, "emptyQuery").max(100) }),
    run: (d: { query: string }) => findEmployee(d.query),
    writes: false,
  },
  late_today: {
    input: z.object({}),
    run: () => lateToday(),
    writes: false,
  },
  attendance_summary: {
    input: periodSchema.extend({
      employee: z.string().trim().max(100).optional(),
    }),
    run: (d: { from: string; to: string; employee?: string }) =>
      attendanceSummary({ from: d.from, to: d.to }, d.employee),
    writes: false,
  },
  assign_request: {
    input: z.object({
      request: z.string().trim().min(1, "badRequestNumber").max(20),
      employee: z.string().trim().max(100).optional(),
      reassign: z.boolean().optional(),
    }),
    run: (d: { request: string; employee?: string; reassign?: boolean }) =>
      assignRequest(d),
    writes: true,
  },
} as const;

type ToolName = keyof typeof tools;

const fail = (
  status: number,
  error: string,
  params: Record<string, unknown> = {},
) => Response.json({ ok: false, error, params }, { status });

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/agent/[tool]">,
) {
  const auth = agentAuth(req);
  if (auth === "notConfigured") return fail(503, "serverKeyMissing");
  if (auth === "denied") return fail(401, "badKey");

  const { tool } = await ctx.params;
  if (!Object.hasOwn(tools, tool))
    return fail(404, "unknownTool", { tool, tools: Object.keys(tools) });
  const t = tools[tool as ToolName];

  let body: unknown = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return fail(400, "badJson");
  }
  const parsed = t.input.safeParse(body);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return fail(400, i?.message ?? "badInput", {
      field: String(i?.path[0] ?? ""),
    });
  }

  try {
    // biome-ignore lint/suspicious/noExplicitAny: вход уже проверен схемой этого инструмента
    const data = await t.run(parsed.data as any);
    if (t.writes) revalidatePath("/[locale]", "layout");
    else
      await db.insert(schema.auditLog).values({
        actorType: "AGENT",
        actorId: "mcp",
        action: `agent.${tool}`,
        entity: "agent",
        after: parsed.data,
      });
    return Response.json({ ok: true, data });
  } catch (e) {
    if (e instanceof AgentError) return fail(e.httpStatus, e.code, e.params);
    console.error("[agent]", tool, e);
    return fail(500, "internal");
  }
}
