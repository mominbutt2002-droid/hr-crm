import { Armchair, Briefcase, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AppShell } from "@/components/app-shell";
import { Avatar } from "@/components/avatar";
import { Reveal } from "@/components/reveal";
import { StatusBadge } from "@/components/status-badge";
import { AttendancePanel } from "@/features/attendance/attendance-panel";
import { getMyToday, getWorkdaySettings } from "@/features/attendance/service";
import { getEmployeeByUserId } from "@/features/employees/queries";
import { MyDeskPlanView } from "@/features/office/my-desk-plan";
import { getMyDeskPlan } from "@/features/office/queries";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";
import { isWorkingDay, lateDeadline, localTimeOn } from "@/lib/time";

export default async function MyDayPage({ params }: PageProps<"/[locale]/me">) {
  const locale = (await params).locale as Locale;
  const user = await requireRole(locale, "EMPLOYEE");
  const t = await getTranslations({ locale });
  // Сотрудник получает только свои данные
  const me = await getEmployeeByUserId(user.id);
  const [today, { settings, locationIntervalSec }, plan] = me
    ? await Promise.all([
        getMyToday(me.id),
        getWorkdaySettings(),
        getMyDeskPlan(me.deskId),
      ])
    : [null, await getWorkdaySettings(), null];
  // Пока не отметил приход — только кнопка «Я пришёл» и своё место
  const gate = !today?.workday;
  const deskLabel = me?.deskCode
    ? `${me.deskCode}${me.deskPc ? ` · ${me.deskPc}` : ""}`
    : null;

  return (
    <AppShell user={user} nav={[{ href: "/me", label: t("nav.myDay") }]}>
      {!me ? (
        <p className="glass rounded-2xl p-6">{t("me.noProfile")}</p>
      ) : (
        <div className="mx-auto max-w-2xl space-y-6">
          <Reveal className="flex items-center gap-4">
            <Avatar
              name={me.fullName}
              seed={me.avatarSeed}
              className="size-16 rounded-3xl text-xl"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {t("me.greeting", {
                  name: me.fullName.split(" ")[0] ?? me.fullName,
                })}
              </h1>
              <StatusBadge
                status={today?.status ?? me.status}
                className="mt-2"
              />
            </div>
          </Reveal>
          {today && (
            <Reveal index={1}>
              <AttendancePanel
                today={today}
                startAt={localTimeOn(
                  today.date,
                  settings.workdayStart,
                  settings.timezone,
                ).toISOString()}
                deadlineAt={lateDeadline(today.date, settings).toISOString()}
                workingDay={isWorkingDay(today.date, settings)}
                deskLabel={deskLabel}
                employeeId={me.id}
                locationIntervalSec={locationIntervalSec}
                plan={plan ? <MyDeskPlanView plan={plan} /> : undefined}
              />
            </Reveal>
          )}
          {!gate && (
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  icon: Briefcase,
                  label: t("me.position"),
                  value: me.position,
                },
                {
                  icon: Users,
                  label: t("me.department"),
                  value:
                    (locale === "uz" ? me.departmentUz : me.departmentRu) ??
                    "—",
                },
                {
                  icon: Armchair,
                  label: t("me.desk"),
                  value: deskLabel ?? t("me.noDesk"),
                },
              ].map((c, i) => (
                <Reveal
                  key={c.label}
                  index={i + 2}
                  className="glass rounded-2xl p-5"
                >
                  <c.icon className="mb-3 size-5 text-primary" />
                  <div className="text-xs text-muted">{c.label}</div>
                  <div className="mt-1 font-semibold">{c.value}</div>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
