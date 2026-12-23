"use client";

import { ArrowRight, WifiOff } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { PlanCanvas, pct, ZoneBox, type ZoneShape } from "./plan-canvas";
import type { OfficePresence, PresenceDot } from "./presence";

/** Как часто мини-карта спрашивает сервер, кто где. */
export const PRESENCE_POLL_MS = 3000;

/** Цвет точки по сотруднику — тот же расчёт, что у аватара, чтобы цвета совпадали. */
function hueOf(d: PresenceDot) {
  let h = 0;
  for (const ch of d.avatarSeed ?? d.name)
    h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/**
 * Мини-карта офиса на главной админа: план и цветные точки тех, кто в офисе.
 * Сама обновляется каждые 3 секунды; во вкладке в фоне не спрашивает сервер.
 */
export function OfficeMiniMap({
  initial,
  aspect,
  image,
  zones,
}: {
  initial: OfficePresence;
  aspect: { w: number; h: number };
  image: { src: string } | null;
  zones: ZoneShape[];
}) {
  const t = useTranslations("miniMap");
  const tz = useTranslations("zoneType");
  const format = useFormatter();
  const [data, setData] = useState(initial);
  const [lost, setLost] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let busy = false;
    const load = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const res = await fetch("/api/office/presence", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as OfficePresence;
        if (!stopped) {
          setData(next);
          setLost(false);
        }
      } catch {
        if (!stopped) setLost(true);
      } finally {
        busy = false;
      }
    };
    const id = setInterval(load, PRESENCE_POLL_MS);
    // Вернулись на вкладку — обновить сразу, не дожидаясь следующего раза
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Сотрудник ушёл из офиса — убрать его подсказку
  const shown = data.dots.find((d) => d.id === active) ?? null;

  const place = (d: PresenceDot) => {
    const zone = d.zone ? d.zone.label || tz(d.zone.type) : null;
    if (d.deskCode && zone) return t("deskInZone", { desk: d.deskCode, zone });
    if (d.deskCode) return t("desk", { desk: d.deskCode });
    if (zone) return t("zone", { zone });
    return t("noPlace");
  };

  return (
    <section className="glass space-y-4 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted" aria-live="polite">
            {t("inOffice", { count: data.dots.length })}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lost ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-st-out">
              <WifiOff className="size-4" /> {t("lost")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-sm text-muted">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-st-in opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2.5 rounded-full bg-st-in" />
              </span>
              {t("auto")}
            </span>
          )}
          <Link
            href="/admin/live"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            {t("more")} <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>

      <PlanCanvas
        aspect={aspect}
        image={image}
        className="mx-auto max-h-[28rem]"
        style={{ maxWidth: `calc(28rem * ${aspect.w} / ${aspect.h})` }}
      >
        {zones.map((z) => (
          <ZoneBox key={z.id} zone={z} />
        ))}
        {data.dots.map((d) => {
          const hue = hueOf(d);
          const on = active === d.id;
          return (
            <button
              key={d.id}
              type="button"
              aria-label={t("dotLabel", { name: d.name, place: place(d) })}
              aria-describedby={on ? "mini-map-tip" : undefined}
              onPointerEnter={() => setActive(d.id)}
              onPointerLeave={() => setActive((a) => (a === d.id ? null : a))}
              onFocus={() => setActive(d.id)}
              onBlur={() => setActive((a) => (a === d.id ? null : a))}
              onClick={() => setActive((a) => (a === d.id ? null : d.id))}
              className={cn(
                "live-dot absolute z-10 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none",
                "focus-visible:ring-4 focus-visible:ring-ring",
                on && "z-20",
              )}
              style={{ left: pct(d.x), top: pct(d.y) }}
            >
              <span
                aria-hidden
                className={cn(
                  "block size-4 rounded-full border-2 border-white shadow-md transition-transform duration-200 motion-reduce:transition-none",
                  on && "scale-125",
                )}
                style={{ background: `oklch(0.62 0.19 ${hue})` }}
              />
            </button>
          );
        })}
        {shown && (
          <div
            id="mini-map-tip"
            role="tooltip"
            className={cn(
              "live-dot pointer-events-none absolute z-30 w-max max-w-56 rounded-xl border border-border bg-card-strong px-3 py-2 text-xs shadow-lg backdrop-blur",
              // Сверху места мало — показываем подсказку под точкой
              shown.y < 0.3
                ? "translate-y-4"
                : "-translate-y-[calc(100%+1rem)]",
              shown.x < 0.2
                ? "translate-x-0"
                : shown.x > 0.8
                  ? "-translate-x-full"
                  : "-translate-x-1/2",
            )}
            style={{ left: pct(shown.x), top: pct(shown.y) }}
          >
            <div className="font-semibold text-sm">{shown.name}</div>
            <div className="text-muted">{place(shown)}</div>
            <div className="text-muted">
              {shown.lastMarkAt
                ? t("lastMark", {
                    time: format.dateTime(new Date(shown.lastMarkAt), {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  })
                : t("noMark")}
            </div>
          </div>
        )}
      </PlanCanvas>

      {data.dots.length === 0 && (
        <p className="text-sm text-muted">{t("empty")}</p>
      )}
    </section>
  );
}
