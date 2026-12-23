"use client";

import {
  Armchair,
  Clock,
  DoorOpen,
  Hand,
  LogIn,
  MapPinOff,
  RotateCcw,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { PhoneReporter } from "@/features/positions/phone-reporter";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { checkIn, finishDay } from "./actions";
import type { MyToday } from "./service";

type Props = {
  today: MyToday;
  startAt: string; // 09:00 сегодня (ISO)
  deadlineAt: string; // 09:05 сегодня (ISO)
  workingDay: boolean;
  deskLabel: string | null;
  plan?: React.ReactNode;
  employeeId: string;
  locationIntervalSec: number;
};

/** Текущее время, обновляется раз в секунду (только в браузере — без расхождения с сервером). */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Геопозиция для проверки радиуса офиса. Если отказали или долго — отмечаемся без неё. */
function getGeo(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
} | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation)
    return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 },
    );
  });
}

export function AttendancePanel({
  today,
  startAt,
  deadlineAt,
  workingDay,
  deskLabel,
  plan,
  employeeId,
  locationIntervalSec,
}: Props) {
  const t = useTranslations("attendance");
  const te = useTranslations("errors");
  const f = useFormatter();
  const router = useRouter();
  const now = useNow();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const day = today.workday;
  const mode: "gate" | "open" | "closed" = !day
    ? "gate"
    : day.state === "CLOSED"
      ? "closed"
      : "open";
  const time = (d: Date | string) =>
    f.dateTime(new Date(d), { hour: "2-digit", minute: "2-digit" });

  function doCheckIn(confirmReopen = false) {
    setError(null);
    start(async () => {
      setLocating(true);
      const geo = await getGeo();
      setLocating(false);
      const res = await checkIn({ geo, confirmReopen });
      if (!res.ok) setError(te(res.error as "generic"));
      router.refresh();
    });
  }

  function doFinish() {
    if (!confirm(t("finishConfirm"))) return;
    setError(null);
    start(async () => {
      const res = await finishDay();
      if (!res.ok) setError(te(res.error as "generic"));
      router.refresh();
    });
  }

  // Подсказка про опоздание до нажатия (решает всё равно сервер)
  const lateNow =
    now && workingDay && now.getTime() > new Date(deadlineAt).getTime();
  const lateNowMin = now
    ? Math.floor((now.getTime() - new Date(startAt).getTime()) / 60_000)
    : 0;

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {mode === "gate" && (
          <motion.section
            key="gate"
            aria-labelledby="gate-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.98 }}
            className="glass relative overflow-hidden rounded-3xl p-6 text-center sm:p-10"
          >
            <div className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl" />
            <h2
              id="gate-title"
              className="relative text-xl font-semibold sm:text-2xl"
            >
              {t("gateTitle")}
            </h2>
            <div
              className="relative mt-3 font-mono text-5xl font-bold tabular-nums tracking-tight sm:text-6xl"
              aria-live="off"
            >
              {now
                ? f.dateTime(now, {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "--:--:--"}
            </div>
            <p
              className={cn(
                "relative mt-2 text-sm",
                !workingDay
                  ? "text-muted"
                  : lateNow
                    ? "text-danger"
                    : "text-st-in",
              )}
            >
              {!workingDay
                ? t("dayOff")
                : lateNow
                  ? t("lateNow", { minutes: lateNowMin })
                  : t("onTimeUntil", { time: time(deadlineAt) })}
            </p>
            <motion.div
              className="relative mt-8"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              <Button
                onClick={() => doCheckIn()}
                disabled={pending}
                className="h-16 w-full max-w-sm rounded-2xl text-lg sm:w-auto sm:px-12"
              >
                <Hand className="size-6" />
                {locating
                  ? t("locating")
                  : pending
                    ? t("saving")
                    : t("checkIn")}
              </Button>
            </motion.div>
            <p className="relative mt-3 text-xs text-muted">{t("geoNote")}</p>
            <div className="relative mt-8 border-t border-border pt-6 text-left">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                <Armchair className="size-4 text-primary" />
                {t("yourDesk")}:{" "}
                <span className="font-semibold">
                  {deskLabel ?? t("noDesk")}
                </span>
              </div>
              {plan}
            </div>
          </motion.section>
        )}

        {mode === "open" && day && (
          <motion.section
            key="open"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="glass space-y-5 rounded-3xl p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm text-muted">
                  <LogIn className="size-4" /> {t("arrivedAt")}
                </div>
                <div className="mt-1 text-3xl font-bold tabular-nums">
                  {time(day.firstInAt)}
                </div>
              </div>
              <LateBadge
                isLate={day.isLate}
                minutes={day.lateMinutes}
                workingDay={workingDay}
              />
            </div>
            <Flags flags={day.flags} />
            {today.status === "OUT" && (
              <PhoneReporter
                employeeId={employeeId}
                intervalSec={locationIntervalSec}
              />
            )}
            {now && (
              <div className="flex items-center gap-2 text-sm text-muted">
                <Clock className="size-4" />
                {t("atWorkFor", {
                  hours: Math.floor(
                    (now.getTime() - new Date(day.firstInAt).getTime()) /
                      3_600_000,
                  ),
                  minutes: Math.floor(
                    ((now.getTime() - new Date(day.firstInAt).getTime()) %
                      3_600_000) /
                      60_000,
                  ),
                })}
              </div>
            )}
            <Button
              onClick={doFinish}
              disabled={pending}
              variant="outline"
              className="h-14 w-full rounded-2xl text-base"
            >
              <DoorOpen className="size-5 text-danger" />
              {pending ? t("saving") : t("finish")}
            </Button>
          </motion.section>
        )}

        {mode === "closed" && day && (
          <motion.section
            key="closed"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="glass space-y-5 rounded-3xl p-6"
          >
            <h2 className="text-xl font-semibold">{t("dayFinished")}</h2>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm text-muted">{t("arrivedAt")}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">
                  {time(day.firstInAt)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{t("leftAt")}</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">
                  {day.endedAt ? time(day.endedAt) : "—"}
                </dd>
              </div>
            </dl>
            <LateBadge
              isLate={day.isLate}
              minutes={day.lateMinutes}
              workingDay={workingDay}
            />
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => confirm(t("reopenConfirm")) && doCheckIn(true)}
              className="w-full"
            >
              <RotateCcw className="size-4" /> {t("checkInAgain")}
            </Button>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {today.events.length > 0 && (
        <section className="glass rounded-3xl p-6">
          <h2 className="mb-3 text-sm font-semibold text-muted">
            {t("journal")}
          </h2>
          <ol className="space-y-2">
            {today.events.map((e) => (
              <li
                key={`${e.type}-${new Date(e.at).getTime()}`}
                className="flex items-center gap-3 text-sm"
              >
                <span className="w-14 font-mono tabular-nums text-muted">
                  {time(e.at)}
                </span>
                <span
                  className={cn(
                    "size-2 rounded-full",
                    e.type === "IN" ? "bg-st-in" : "bg-st-off",
                  )}
                />
                {e.type === "IN"
                  ? t("eventIn")
                  : t(`eventOut.${e.reason ?? "END_OF_DAY"}`)}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function LateBadge({
  isLate,
  minutes,
  workingDay,
}: {
  isLate: boolean;
  minutes: number;
  workingDay: boolean;
}) {
  const t = useTranslations("attendance");
  if (!workingDay)
    return (
      <span className="rounded-full bg-fg/5 px-3 py-1.5 text-sm text-muted">
        {t("dayOffShort")}
      </span>
    );
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1.5 text-sm font-medium",
        isLate ? "bg-danger/10 text-danger" : "bg-st-in/15 text-st-in",
      )}
    >
      {isLate ? t("late", { minutes }) : t("onTime")}
    </span>
  );
}

function Flags({ flags }: { flags: string[] }) {
  const t = useTranslations("attendance.flags");
  const shown = flags.filter((f) => f === "OUTSIDE_RADIUS" || f === "NO_GEO");
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {shown.map((f) => (
        <span
          key={f}
          className="inline-flex items-center gap-1.5 rounded-full bg-st-out/15 px-3 py-1 text-xs text-st-out"
        >
          <MapPinOff className="size-3.5" /> {t(f as "NO_GEO")}
        </span>
      ))}
    </div>
  );
}
