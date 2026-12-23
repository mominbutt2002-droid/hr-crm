"use client";

import {
  Bot,
  Car,
  Footprints,
  MapPin,
  Radio,
  Smartphone,
  WifiOff,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import type { PositionSource } from "@/db/schema";
import { cn } from "@/lib/utils";
import { LivePlan } from "./live-plan";
import type { LivePerson, LiveSnapshot } from "./service";
import { vectorMeters } from "./sim-math";
import { SimToggle } from "./sim-toggle";
import { useLiveSnapshot, useTick } from "./use-live";

// Карта работает только в браузере (WebGL)
const LiveMap = dynamic(() => import("./live-map").then((m) => m.LiveMap), {
  ssr: false,
  loading: () => (
    <div className="h-96 w-full animate-pulse rounded-3xl bg-card" />
  ),
});

const sourceIcon: Record<PositionSource, typeof Bot> = {
  SIMULATOR: Bot,
  PHONE: Smartphone,
  SENSOR: Radio,
};

export function LiveView({
  initial,
  aspect,
  image,
  simRunning,
}: {
  initial: LiveSnapshot;
  aspect: { w: number; h: number };
  image: { src: string } | null;
  simRunning: boolean;
}) {
  const t = useTranslations("live");
  const tz = useTranslations("zoneType");
  const f = useFormatter();
  const { snap, conn } = useLiveSnapshot(initial);
  const now = useTick();
  const [selected, setSelected] = useState<string | null>(null);

  const inside = snap.people.filter((p) => p.status === "IN");
  const outside = snap.people.filter((p) => p.status === "OUT");
  const lastAt = Math.max(
    0,
    ...snap.people.map((p) => (p.position ? Date.parse(p.position.at) : 0)),
  );

  function where(p: LivePerson) {
    if (p.status === "IN") {
      const pos = p.position?.kind === "INDOOR" ? p.position : null;
      const zone = pos?.zoneId
        ? snap.zones.find((z) => z.id === pos.zoneId)
        : null;
      if (!pos) return t("atDesk");
      return zone ? (zone.label ?? tz(zone.type)) : t("inOffice");
    }
    if (p.position?.kind !== "OUTDOOR") return t("noPositionYet");
    if (p.target) {
      const m = vectorMeters(p.position, p.target).meters;
      return m < 60
        ? t("atClient", { label: p.target.label })
        : t("goingTo", {
            number: p.target.requestNumber,
            km: f.number(m / 1000, {
              maximumFractionDigits: 1,
              minimumFractionDigits: 1,
            }),
          });
    }
    return p.outReason
      ? t(`walking.${p.outReason as "LUNCH"}`)
      : t("walking.PERSONAL");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <output
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-3 py-1 font-medium",
            conn === "lost"
              ? "bg-danger/10 text-danger"
              : "bg-st-in/15 text-st-in",
          )}
        >
          {conn === "lost" ? (
            <WifiOff className="size-4" />
          ) : (
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-st-in opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-st-in" />
            </span>
          )}
          {conn === "lost" ? t("reconnecting") : t("live")}
        </output>
        {lastAt > 0 && now && (
          <span className="text-muted">
            {t("updatedAgo", {
              seconds: Math.max(0, Math.round((now - lastAt) / 1000)),
            })}
          </span>
        )}
        <div className="ml-auto">
          <SimToggle
            initialRunning={simRunning}
            nobody={snap.people.length === 0}
          />
        </div>
      </div>

      {snap.people.length === 0 && (
        <p className="glass rounded-3xl p-6 text-sm text-muted">
          {t("nobody")}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section aria-labelledby="live-office" className="space-y-3">
            <h2
              id="live-office"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <span className="size-2.5 rounded-full bg-st-in" />{" "}
              {t("inOfficeTitle", { count: inside.length })}
            </h2>
            <LivePlan
              snap={snap}
              aspect={aspect}
              image={image}
              selectedId={selected}
              onSelect={setSelected}
            />
          </section>
          <section aria-labelledby="live-city" className="space-y-3">
            <h2
              id="live-city"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <span className="size-2.5 rounded-full bg-st-out" />{" "}
              {t("outsideTitle", { count: outside.length })}
            </h2>
            <LiveMap
              snap={snap}
              selectedId={selected}
              onSelect={setSelected}
              labels={{
                office: t("office"),
                target: (n, label) => `${n} · ${label}`,
              }}
            />
          </section>
        </div>

        <aside className="xl:sticky xl:top-24 xl:self-start">
          <ul className="glass divide-y divide-border rounded-3xl p-2">
            {snap.people.map((p) => {
              const Src = p.position ? sourceIcon[p.position.source] : null;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(p.id)}
                    aria-pressed={selected === p.id}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-fg/5",
                      selected === p.id && "bg-primary/10",
                    )}
                  >
                    <Avatar
                      name={p.name}
                      seed={p.avatarSeed}
                      className="size-9 rounded-xl text-xs"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {p.name}
                      </span>
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                        {p.status === "IN" ? (
                          <MapPin className="size-3 shrink-0 text-st-in" />
                        ) : p.target ? (
                          <Car className="size-3 shrink-0 text-st-out" />
                        ) : (
                          <Footprints className="size-3 shrink-0 text-st-out" />
                        )}
                        <span className="truncate">{where(p)}</span>
                      </span>
                    </span>
                    {Src && p.position && (
                      <Src
                        className="size-4 shrink-0 text-muted"
                        aria-label={t(`source.${p.position.source}`)}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 px-2 text-xs text-muted">{t("privacy")}</p>
        </aside>
      </div>
    </div>
  );
}
