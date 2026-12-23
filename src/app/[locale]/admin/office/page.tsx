import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { PlanEditor } from "@/features/office/plan-editor";
import { getOfficePlan } from "@/features/office/queries";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function OfficePlanPage({
  params,
}: PageProps<"/[locale]/admin/office">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const data = await getOfficePlan();
  return (
    <div className="space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("office.title")}
        </h1>
        <p className="mt-1 text-muted">
          {data.image
            ? t("office.subtitleImage")
            : t("office.subtitleGenerated")}
        </p>
      </Reveal>
      <Reveal index={1}>
        <PlanEditor data={data} />
      </Reveal>
    </div>
  );
}
