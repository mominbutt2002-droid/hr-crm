import { AlarmClock, CircleCheck, UserX } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import { Reveal } from "@/components/reveal";
import type { Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { TodayOverview } from "./service";

/** Блок на главной админа: кто не отметился после 09:05 и кто опоздал. */
export async function TodayOverviewSection({
  data,
  locale,
}: {
  data: TodayOverview;
  locale: Locale;
}) {
  const t = await getTranslations({ locale, namespace: "attendanceAdmin" });
  const f = await getFormatter({ locale });
  const time = (d: Date) =>
    f.dateTime(d, { hour: "2-digit", minute: "2-digit" });
  const deadline = time(data.deadline);

  let missing: React.ReactNode;
  if (!data.workingDay) {
    missing = <Empty icon={CircleCheck} text={t("dayOff")} />;
  } else if (!data.afterDeadline) {
    missing = (
      <Empty icon={AlarmClock} text={t("beforeDeadline", { time: deadline })} />
    );
  } else if (data.notCheckedIn.length === 0) {
    missing = <Empty icon={CircleCheck} text={t("allCheckedIn")} tone="ok" />;
  } else {
    missing = (
      <ul className="divide-y divide-border">
        {data.notCheckedIn.map((p, i) => (
          <Reveal
            as="li"
            key={p.id}
            index={i}
            className="flex items-center gap-3 py-2.5"
          >
            <Avatar
              name={p.fullName}
              seed={p.avatarSeed}
              className="size-9 rounded-xl text-xs"
            />
            <div className="min-w-0">
              <div className="truncate font-medium">{p.fullName}</div>
              <div className="truncate text-xs text-muted">{p.position}</div>
            </div>
          </Reveal>
        ))}
      </ul>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-labelledby="missing-title"
        className="glass rounded-3xl p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="missing-title"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <UserX className="size-5 text-danger" />
            {t("missingTitle", { time: deadline })}
          </h2>
          {data.workingDay && data.afterDeadline && (
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums",
                data.notCheckedIn.length
                  ? "bg-danger/10 text-danger"
                  : "bg-st-in/15 text-st-in",
              )}
            >
              {data.notCheckedIn.length}
            </span>
          )}
        </div>
        {missing}
        <p className="mt-4 text-xs text-muted">
          {t("checkedInCount", { count: data.checkedIn, total: data.total })}
        </p>
      </section>

      <section aria-labelledby="late-title" className="glass rounded-3xl p-6">
        <h2
          id="late-title"
          className="mb-4 flex items-center gap-2 text-lg font-semibold"
        >
          <AlarmClock className="size-5 text-st-out" />
          {t("lateTitle")}
        </h2>
        {data.late.length === 0 ? (
          <Empty icon={CircleCheck} text={t("noLate")} tone="ok" />
        ) : (
          <ul className="divide-y divide-border">
            {data.late.map((p, i) => (
              <Reveal
                as="li"
                key={p.id}
                index={i}
                className="flex items-center gap-3 py-2.5"
              >
                <Avatar
                  name={p.fullName}
                  seed={p.avatarSeed}
                  className="size-9 rounded-xl text-xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.fullName}</div>
                  <div className="text-xs text-muted">
                    {t("arrived", {
                      time: p.workday ? time(p.workday.firstInAt) : "—",
                    })}
                  </div>
                </div>
                <span className="rounded-full bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger tabular-nums">
                  {t("lateMinutes", { minutes: p.workday?.lateMinutes ?? 0 })}
                </span>
              </Reveal>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Empty({
  icon: Icon,
  text,
  tone,
}: {
  icon: typeof UserX;
  text: string;
  tone?: "ok";
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-2 py-4 text-sm",
        tone === "ok" ? "text-st-in" : "text-muted",
      )}
    >
      <Icon className="size-4 shrink-0" />
      {text}
    </p>
  );
}
