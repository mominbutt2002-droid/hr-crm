# MCP-сервер Офис-CRM

Даёт ИИ-агенту (Claude) пять инструментов: `where_is_everyone`, `find_employee`, `late_today`,
`attendance_summary`, `assign_request`. Подробности и правила — в [SPEC.md](../SPEC.md), раздел 6.

## Подключение

1. Придумайте ключ не короче 16 символов (например, `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`).
2. Вставьте его в **два** файла (оба в git не попадают):
   - `.env.local` в корне проекта — строка `MCP_TOKEN=...` (ключ, который ждёт сайт);
   - `mcp-server/.env.local` — строка `MCP_TOKEN=...` (ключ, который предъявляет агент).
3. Перезапустите сайт (`pnpm dev`).
4. Проверьте: `pnpm mcp:check`.
5. Агент подключается сам по файлу `.mcp.json` в корне проекта (сервер `office-crm`). При первом запуске Claude Code спросит, доверять ли ему.

Без ключа сервер ничего не отдаёт и отвечает понятным сообщением, что делать.
