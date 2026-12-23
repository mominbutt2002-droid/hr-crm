import { readFileSync } from "node:fs";
import path from "node:path";
import { createTranslator } from "use-intl/core";
import { config, ROOT_DIR } from "./config";

// Тексты — из тех же файлов переводов, что и у сайта (messages/ru.json, messages/uz.json)
const messages = JSON.parse(
  readFileSync(
    path.join(ROOT_DIR, "messages", `${config.locale}.json`),
    "utf8",
  ),
);

const translator = createTranslator({ locale: config.locale, messages });

type Values = Record<string, string | number>;

/** Перевод по полному ключу, например "mcp.errors.badKey". */
export function t(key: string, values?: Values): string {
  return (translator as unknown as (k: string, v?: Values) => string)(
    key,
    values,
  );
}

/** Есть ли такой ключ в переводах. */
export function has(key: string): boolean {
  return (translator as unknown as { has: (k: string) => boolean }).has(key);
}
