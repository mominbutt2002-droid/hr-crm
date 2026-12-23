import { Pencil, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ViewTransition } from "react";
import { Avatar } from "@/components/avatar";
import { Reveal } from "@/components/reveal";
import { StatusBadge } from "@/components/status-badge";
import { buttonClass } from "@/components/ui/button";
import { listEmployees } from "@/features/employees/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";
import { cn } from "@/lib/utils";

export default async function EmployeesPage({
  params,
}: PageProps<"/[locale]/admin/employees">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const rows = await listEmployees();

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {t("employees.title")}
          </h1>
          <p className="mt-1 text-muted">
            {t("employees.subtitle", { count: rows.length })}
          </p>
        </div>
        <Link href="/admin/employees/new" className={buttonClass("primary")}>
          <Plus className="size-4" /> {t("employees.add")}
        </Link>
      </Reveal>

      {rows.length === 0 ? (
        <p className="glass rounded-2xl p-8 text-center text-muted">
          {t("employees.empty")}
        </p>
      ) : (
        <ul className="grid gap-3">
          {rows.map((e, i) => (
            <Reveal
              as="li"
              key={e.id}
              index={i}
              className={cn(
                "glass group grid items-center gap-x-4 gap-y-2 rounded-2xl p-4 transition-colors duration-300 hover:bg-card-strong",
                "grid-cols-[auto_1fr_auto] md:grid-cols-[auto_2fr_1fr_1fr_auto_auto]",
                !e.isActive && "opacity-55",
              )}
            >
              <Avatar name={e.fullName} seed={e.avatarSeed} />
              <div className="min-w-0">
                <ViewTransition
                  name={`employee-${e.id}`}
                  share="morph"
                  default="none"
                >
                  <div className="truncate font-semibold">{e.fullName}</div>
                </ViewTransition>
                <div className="truncate text-sm text-muted">
                  {e.position}
                  {(locale === "uz" ? e.departmentUz : e.departmentRu) &&
                    ` · ${locale === "uz" ? e.departmentUz : e.departmentRu}`}
                </div>
              </div>
              <div className="hidden text-sm md:block">
                <div className="text-xs text-muted">
                  {t("employees.col.username")}
                </div>
                <code className="font-mono">{e.username}</code>
              </div>
              <div className="hidden text-sm md:block">
                <div className="text-xs text-muted">
                  {t("employees.col.desk")}
                </div>
                {e.deskCode ?? "—"}
              </div>
              <div className="hidden md:block">
                {e.isActive ? (
                  <StatusBadge status={e.status} />
                ) : (
                  <span className="text-xs text-muted">
                    {t("employees.inactive")}
                  </span>
                )}
              </div>
              <Link
                href={`/admin/employees/${e.id}`}
                aria-label={`${t("employees.edit")}: ${e.fullName}`}
                className={buttonClass("ghost", "h-10 px-3")}
              >
                <Pencil className="size-4" />
                <span className="hidden lg:inline">{t("employees.edit")}</span>
              </Link>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}
