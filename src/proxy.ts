import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intl = createIntlMiddleware(routing);

// Быстрая проверка: без cookie сессии — сразу на вход.
// Настоящая проверка сессии и роли делается на сервере в каждом разделе.
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, maybeLocale, section] = pathname.split("/");
  const locale = (routing.locales as readonly string[]).includes(maybeLocale)
    ? maybeLocale
    : routing.defaultLocale;

  if ((section === "admin" || section === "me") && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
  }
  return intl(request);
}

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
