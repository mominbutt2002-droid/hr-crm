import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { getOfficePlan } from "@/features/office/queries";
import { LiveView } from "@/features/positions/live-view";
import { getLiveSnapshot } from "@/features/positions/service";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";
import { simRunningPid } from "@/lib/sim-control";

export default async function LivePage({
  params,
}: PageProps<"/[locale]/admin/live">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale, namespace: "live" });
  const [snap, plan] = await Promise.all([getLiveSnapshot(), getOfficePlan()]);
  return (
    <div className="space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-muted">{t("subtitle")}</p>
      </Reveal>
      <Reveal index={1}>
        <LiveView
          initial={snap}
          aspect={plan.aspect}
          image={plan.image}
          simRunning={simRunningPid() !== null}
        />
      </Reveal>
    </div>
  );
}
