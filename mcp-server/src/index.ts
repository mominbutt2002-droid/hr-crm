#!/usr/bin/env node
// MCP-сервер Офис-CRM для ИИ-агента (транспорт stdio).
// Ходит в CRM по адресу /api/agent/* с секретным ключом MCP_TOKEN — без ключа CRM никого не пускает.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { config } from "./config";
import { callCrm, UserError } from "./crm";
import {
  type AssignData,
  type FindData,
  formatAssign,
  formatFind,
  formatLate,
  formatSummary,
  formatWhere,
  type LateData,
  type SummaryData,
  type WhereData,
} from "./format";
import { t } from "./i18n";

const server = new McpServer({ name: "office-crm", version: "1.0.0" });

/** Вызов CRM + оформление ответа; любая ошибка — понятным текстом с isError. */
async function run<T>(tool: string, body: object, format: (d: T) => string) {
  try {
    const data = await callCrm<T>(tool, body);
    return { content: [{ type: "text" as const, text: format(data) }] };
  } catch (e) {
    const text = e instanceof UserError ? e.message : t("mcp.errors.internal");
    if (!(e instanceof UserError)) console.error("[office-crm]", e);
    return { isError: true, content: [{ type: "text" as const, text }] };
  }
}

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("Дата в формате ГГГГ-ММ-ДД, по Ташкенту");

server.registerTool(
  "where_is_everyone",
  {
    title: "Где сейчас все сотрудники",
    description:
      "Список всех работающих сотрудников: статус (в офисе / вне офиса / не на работе), с какого времени, причина выхода. " +
      "Для тех, кто в офисе, — зона на плане и рабочее место; для тех, кто вне офиса, — заявка и последние координаты в городе.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  () => run<WhereData>("where_is_everyone", {}, formatWhere),
);

server.registerTool(
  "find_employee",
  {
    title: "Найти сотрудника по имени",
    description:
      "Ищет сотрудника по имени или фамилии (можно часть, кириллицей или латиницей). " +
      "Возвращает должность, отдел, статус, место, приход и опоздание за сегодня, активные заявки.",
    inputSchema: {
      query: z
        .string()
        .min(1)
        .describe("Имя, фамилия или их часть, например «Азизова» или «Madina»"),
    },
    annotations: { readOnlyHint: true },
  },
  ({ query }) => run<FindData>("find_employee", { query }, formatFind),
);

server.registerTool(
  "late_today",
  {
    title: "Кто сегодня опоздал",
    description:
      "Кто сегодня опоздал и на сколько минут (опоздание считается от начала дня, приход до конца запаса — вовремя). " +
      "Также сколько человек отметилось и кто ещё не пришёл.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  () => run<LateData>("late_today", {}, formatLate),
);

server.registerTool(
  "attendance_summary",
  {
    title: "Сводка прихода и ухода за период",
    description:
      "Сводка за период, как в Excel-отчёте: по каждому сотруднику — дней на работе, опозданий, часов в офисе и вне офиса; " +
      "по дням — приход, уход, опоздание в минутах, время в офисе и вне офиса. Период — не больше года.",
    inputSchema: {
      from: dateField.describe("Начало периода, ГГГГ-ММ-ДД"),
      to: dateField.describe("Конец периода включительно, ГГГГ-ММ-ДД"),
      employee: z
        .string()
        .optional()
        .describe("Необязательно: имя сотрудника, чтобы показать только его"),
    },
    annotations: { readOnlyHint: true },
  },
  (args) => run<SummaryData>("attendance_summary", args, formatSummary),
);

server.registerTool(
  "assign_request",
  {
    title: "Назначить заявку свободному сотруднику",
    description:
      "Назначает заявку сотруднику, который сейчас в офисе и не занят другими заявками. " +
      "Если сотрудник не указан, система сама выберет того, кто дольше всех в офисе без задачи. " +
      "Уже назначенную заявку передаёт другому только при reassign: true. Выполненные заявки не трогает. Изменяет данные.",
    inputSchema: {
      request: z.string().min(1).describe("Номер заявки: Z-0007 или просто 7"),
      employee: z
        .string()
        .optional()
        .describe(
          "Необязательно: имя сотрудника; он должен быть в офисе и свободен",
        ),
      reassign: z
        .boolean()
        .optional()
        .describe("Передать уже назначенную заявку другому сотруднику"),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
  },
  (args) => run<AssignData>("assign_request", args, formatAssign),
);

if (!config.token) console.error(`[office-crm] ${t("mcp.errors.noKey")}`);

await server.connect(new StdioServerTransport());
