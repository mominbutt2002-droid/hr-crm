import { CalendarRange, Download, Eye } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { Button, buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { getWorkdaySettings } from "@/features/attendance/service";
import { formatHM } from "@/features/reports/compute";
import {
  type Period,
  periodSchema,
  presetPeriods,
} from "@/features/reports/period";
import { getAttendanceReport } from "@/features/reports/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";
import { localDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export default async function ReportsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/reports">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale, namespace: "reports" });
  const te = await getTranslations({ locale, namespace: "errors" });
  const f = await getFormatter({ locale });
  const sp = await searchParams;

  const { settings } = await getWorkdaySettings();
  const today = localDateKey(new Date(), settings.timezone);
  const presets = presetPeriods(today);
  // По умолчанию — текущий месяц
  const raw = {
    from: typeof sp.from === "string" ? sp.from : presets.month.from,
    to: typeof sp.to === "string" ? sp.to : presets.month.to,
  };
  const parsed = periodSchema.safeParse(raw);
  const period: Period | null = parsed.success ? parsed.data : null;
  const report = period ? await getAttendanceReport(period) : null;
  const hm = (ms: number) => t("hm", formatHM(ms));
  const isPreset = (p: Period) =>
    period?.from === p.from && period?.to === p.to;

  return (
    <div className="space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-muted">{t("subtitle")}</p>
      </Reveal>

      <Reveal index={1}>
        <form method="get" className="glass space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap gap-2">
            {(["today", "week", "month", "lastMonth"] as const).map((k) => (
              <Link
                key={k}
                href={{ pathname: "/admin/reports", query: presets[k] }}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  isPreset(presets[k])
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted hover:text-fg",
                )}
              >
                {t(`preset.${k}`)}
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="grid gap-1.5 text-sm font-medium">
              {t("from")}
              <input
                type="date"
                name="from"
                defaultValue={raw.from}
                required
                className={cn(inputClass, "w-44")}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              {t("to")}
              <input
                type="date"
                name="to"
                defaultValue={raw.to}
                required
                className={cn(inputClass, "w-44")}
              />
            </label>
            <input type="hidden" name="locale" value={locale} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="outline">
                <Eye className="size-4" /> {t("show")}
              </Button>
              {/* Та же форма, но отправляется на адрес файла — браузер скачивает xlsx */}
              <button
                type="submit"
                formAction="/api/reports/attendance"
                className={buttonClass("primary")}
              >
                <Download className="size-4" /> {t("download")}
              </button>
            </div>
          </div>
          {!parsed.success && (
            <p
              role="alert"
              className="rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger"
            >
              {te((parsed.error.issues[0]?.message ?? "badDate") as "badDate")}
            </p>
          )}
          <p className="text-xs text-muted">{t("fileHint")}</p>
        </form>
      </Reveal>

      {report && (
        <Reveal index={2}>
          <section
            aria-labelledby="preview-title"
            className="glass overflow-hidden rounded-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-5 pb-3">
              <h2
                id="preview-title"
                className="flex items-center gap-2 text-lg font-semibold"
              >
                <CalendarRange className="size-5 text-primary" />
                {t("preview", {
                  from: f.dateTime(new Date(`${report.from}T12:00:00Z`), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }),
                  to: f.dateTime(new Date(`${report.to}T12:00:00Z`), {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }),
                })}
              </h2>
              <span className="text-sm text-muted">
                {t("dayRows", { count: report.days.length })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-fg/[0.04] text-left text-xs text-muted">
                  <tr>
                    <th className="px-6 py-2.5 font-medium">
                      {t("excel.employee")}
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      {t("excel.daysAtWork")}
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      {t("excel.lates")}
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      {t("excel.hoursInOffice")}
                    </th>
                    <th className="px-6 py-2.5 text-right font-medium">
                      {t("excel.hoursOutside")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.summary.map((r) => (
                    <tr key={r.employee}>
                      <td className="px-6 py-2.5 font-medium">{r.employee}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {r.days}
                      </td>
                      <td
                        className={cn(
                          "px-4 py-2.5 text-right tabular-nums",
                          r.lates > 0 && "text-danger",
                        )}
                      >
                        {r.lates}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {hm(r.inOfficeMs)}
                      </td>
                      <td className="px-6 py-2.5 text-right tabular-nums">
                        {hm(r.outMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.days.length === 0 && (
              <p className="px-6 pb-5 text-sm text-muted">{t("empty")}</p>
            )}
          </section>
        </Reveal>
      )}
    </div>
  );
}
