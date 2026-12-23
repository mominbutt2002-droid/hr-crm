import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { db, schema } from "@/db";
import type { Role } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { auth } from "./auth";

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  role: Role;
};

/** Текущий пользователь или null. Читает сессию один раз за запрос. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const [u] = await db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      username: schema.user.username,
      role: schema.user.role,
    })
    .from(schema.user)
    .where(eq(schema.user.id, s.user.id));
  if (!u) return null;
  return { ...u, username: u.username ?? "" };
});

export async function requireUser(locale: string): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) return redirect({ href: "/login", locale: locale as Locale });
  return u;
}

export async function requireRole(
  locale: string,
  role: Role,
): Promise<CurrentUser> {
  const u = await requireUser(locale);
  if (u.role !== role) {
    return redirect({
      href: u.role === "ADMIN" ? "/admin" : "/me",
      locale: locale as Locale,
    });
  }
  return u;
}

/** Проверка для Server Actions: бросает ошибку, а не перенаправляет. */
export async function assertAdmin(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u || u.role !== "ADMIN") throw new Error("FORBIDDEN");
  return u;
}
