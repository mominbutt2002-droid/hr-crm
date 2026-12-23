import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { buttonClass } from "@/components/ui/button";
import type { Status } from "@/db/schema";
import { getTodayOverview } from "@/features/attendance/service";
import { TodayOverviewSection } from "@/features/attendance/today-overview";
import { listEmployees } from "@/features/employees/queries";
import { OfficeMiniMap } from "@/features/office/office-mini-map";
import { buildPresence } from "@/features/office/presence";
import { getOfficePlan } from "@/features/office/queries";
import { getLiveSnapshot } from "@/features/positions/service";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";
import { cn } from "@/lib/utils";

const tone: Record<Status, string> = {
  IN: "from-st-in/25 text-st-in",
  OUT: "from-st-out/25 text-st-out",
  OFF: "from-st-off/25 text-st-off",
};

export default async function AdminDashboard({
  params,
}: PageProps<"/[locale]/admin">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  // Сначала сводка за сегодня: она закрывает забытые дни, и статусы ниже уже свежие
  const today = await getTodayOverview();
  const [employees, snap, plan] = await Promise.all([
    listEmployees(),
    getLiveSnapshot(),
    getOfficePlan(),
  ]);
  const active = employees.filter((e) => e.isActive);
  const count = (s: Status) => active.filter((e) => e.status === s).length;

  return (
    <div className="space-y-8">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("dashboard.title")}
        </h1>
        <p className="mt-1 text-muted">{t("dashboard.subtitle")}</p>
      </Reveal>
      <div className="grid gap-4 sm:grid-cols-3">
        {(["IN", "OUT", "OFF"] as const).map((s, i) => (
          <Reveal key={s} index={i + 1}>
            <div
              className={cn(
                "glass relative overflow-hidden rounded-3xl bg-linear-to-br to-transparent p-6",
                tone[s],
              )}
            >
              <div className="text-5xl font-bold tabular-nums">{count(s)}</div>
              <div className="mt-2 text-sm font-medium text-fg">
                {t(`status.${s}`)}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal index={4}>
        <OfficeMiniMap
          initial={buildPresence(snap)}
          aspect={plan.aspect}
          image={plan.image}
          zones={snap.zones}
        />
      </Reveal>
      <Reveal index={5}>
        <TodayOverviewSection data={today} locale={locale} />
      </Reveal>
      <Reveal
        index={6}
        className="glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6"
      >
        <div>
          <div className="text-sm text-muted">{t("dashboard.total")}</div>
          <div className="text-2xl font-bold">{active.length}</div>
        </div>
        <Link href="/admin/employees" className={buttonClass("outline")}>
          {t("dashboard.manage")} <ArrowRight className="size-4" />
        </Link>
      </Reveal>
    </div>
  );
}
