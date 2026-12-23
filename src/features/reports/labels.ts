import "server-only";
import { getFormatter, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import type { ReportLabels } from "./excel";

/** Заголовки файла на языке интерфейса админа. */
export async function reportLabels(
  locale: Locale,
  from: string,
  to: string,
): Promise<ReportLabels> {
  const t = await getTranslations({ locale, namespace: "reports.excel" });
  const f = await getFormatter({ locale });
  const d = (key: string) =>
    f.dateTime(new Date(`${key}T12:00:00Z`), {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    });
  return {
    title: t("title", { from: d(from), to: d(to) }),
    generated: t("generated", {
      at: f.dateTime(new Date(), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }),
    sheetSummary: t("sheetSummary"),
    sheetDays: t("sheetDays"),
    employee: t("employee"),
    daysAtWork: t("daysAtWork"),
    lates: t("lates"),
    hoursInOffice: t("hoursInOffice"),
    hoursOutside: t("hoursOutside"),
    date: t("date"),
    arrival: t("arrival"),
    departure: t("departure"),
    lateMinutes: t("lateMinutes"),
    total: t("total"),
    noCheckout: t("noCheckout"),
    stillAtWork: t("stillAtWork"),
  };
}
