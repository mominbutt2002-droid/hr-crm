"use client";

import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { PlanCanvas, pct, ZoneBox } from "./plan-canvas";
import type { MyDeskPlan } from "./queries";

/** Мини-план офиса: своё место подсвечено, остальные — просто точки. */
export function MyDeskPlanView({ plan }: { plan: MyDeskPlan }) {
  const t = useTranslations("attendance");
  const reduce = useReducedMotion();
  const mine = plan.mine;
  return (
    <figure className="space-y-2">
      <PlanCanvas
        aspect={plan.aspect}
        image={plan.image}
        className="rounded-2xl"
      >
        {plan.zones.map((z) => (
          <ZoneBox key={z.id} zone={z} />
        ))}
        {plan.desks
          .filter((d) => !d.mine)
          .map((d) => (
            <span
              key={d.id}
              aria-hidden
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted/50"
              style={{ left: pct(d.x), top: pct(d.y) }}
            />
          ))}
        {mine && (
          <div
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: pct(mine.x), top: pct(mine.y) }}
          >
            {!reduce && (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-primary"
                animate={{ scale: [1, 2.4], opacity: [0.5, 0] }}
                transition={{
                  duration: 1.6,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "easeOut",
                }}
              />
            )}
            <span className="relative flex size-9 items-center justify-center rounded-full border-2 border-white bg-primary text-[11px] font-bold text-primary-fg shadow-lg">
              {mine.code}
            </span>
          </div>
        )}
      </PlanCanvas>
      <figcaption className="text-center text-xs text-muted">
        {mine
          ? t("planCaption", { code: mine.code, pc: mine.pcNumber ?? "—" })
          : t("noDeskOnPlan")}
      </figcaption>
    </figure>
  );
}
