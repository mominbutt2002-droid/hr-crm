"use client";

import { useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { PlanCanvas, pct, ZoneBox } from "@/features/office/plan-canvas";
import type { LiveSnapshot } from "./service";

/** План офиса: сотрудники «в офисе» плавно переходят из комнаты в комнату. */
export function LivePlan({
  snap,
  aspect,
  image,
  selectedId,
  onSelect,
}: {
  snap: LiveSnapshot;
  aspect: { w: number; h: number };
  image: { src: string } | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations("live");
  const inside = snap.people.filter((p) => p.status === "IN");
  return (
    <PlanCanvas aspect={aspect} image={image}>
      {snap.zones.map((z) => (
        <ZoneBox key={z.id} zone={z} />
      ))}
      {inside
        .filter((p) => p.desk)
        .map((p) => (
          <span
            key={`desk-${p.id}`}
            aria-hidden
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted/60"
            style={{ left: pct(p.desk?.x ?? 0), top: pct(p.desk?.y ?? 0) }}
          />
        ))}
      {inside.map((p) => {
        // Нет точки от датчика или имитации — сотрудник на своём месте
        const at = p.position?.kind === "INDOOR" ? p.position : p.desk;
        if (!at) return null;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            aria-label={t("personOnPlan", { name: p.name })}
            aria-pressed={selectedId === p.id}
            className="live-dot absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-ring"
            style={{ left: pct(at.x), top: pct(at.y) }}
          >
            <Avatar
              name={p.name}
              seed={p.avatarSeed}
              className={`size-8 rounded-xl border-2 text-[10px] ${selectedId === p.id ? "border-primary ring-4 ring-ring" : "border-st-in"}`}
            />
          </button>
        );
      })}
    </PlanCanvas>
  );
}
