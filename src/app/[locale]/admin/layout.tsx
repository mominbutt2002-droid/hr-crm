import { getTranslations } from "next-intl/server";
import { AppShell } from "@/components/app-shell";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function AdminLayout({
  children,
  params,
}: LayoutProps<"/[locale]/admin">) {
  const locale = (await params).locale as Locale;
  const user = await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale, namespace: "nav" });
  return (
    <AppShell
      user={user}
      nav={[
        { href: "/admin", label: t("dashboard") },
        { href: "/admin/live", label: t("live") },
        { href: "/admin/requests", label: t("requests") },
        { href: "/admin/clients", label: t("clients") },
        { href: "/admin/office", label: t("office") },
        { href: "/admin/employees", label: t("employees") },
        { href: "/admin/reports", label: t("reports") },
      ]}
    >
      {children}
    </AppShell>
  );
}
