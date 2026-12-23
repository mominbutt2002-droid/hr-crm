import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/session";

// Главная: отправляем в нужный раздел по роли
export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/login", locale });
  else redirect({ href: user.role === "ADMIN" ? "/admin" : "/me", locale });
}
