import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "file:data/office.db";

// В базу пишут сразу несколько процессов (сайт, сиды, скрипты), а имитация шлёт точки
// каждые 3 секунды. timeout — ждать освобождения базы до 5 секунд, а не падать сразу
// с «database is locked».
export const db = drizzle(createClient({ url, timeout: 5000 }), { schema });
export { schema };
