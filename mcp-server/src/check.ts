// Самопроверка: pnpm mcp:check — запускает MCP-сервер так же, как агент,
// показывает список инструментов и вызывает безопасные (только чтение).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "office-crm-check", version: "1.0.0" });
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "mcp-server/src/index.ts"],
    stderr: "ignore",
  }),
);

const { tools } = await client.listTools();
console.log(
  `Инструменты (${tools.length}): ${tools.map((t) => t.name).join(", ")}`,
);

for (const name of ["late_today", "where_is_everyone"]) {
  const r = await client.callTool({ name, arguments: {} });
  const text = (r.content as { type: string; text?: string }[])
    .map((c) => c.text ?? "")
    .join("\n");
  console.log(`\n=== ${name}${r.isError ? " — ОШИБКА" : ""} ===\n${text}`);
  if (r.isError) {
    process.exitCode = 1;
    break;
  }
}
await client.close();
