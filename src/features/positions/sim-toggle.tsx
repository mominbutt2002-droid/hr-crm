"use client";

import { Bot, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { getSimulationStatus, setSimulation } from "./sim-actions";

/** Кнопка «Имитация: вкл/выкл» для админа. */
export function SimToggle({
  initialRunning,
  nobody,
}: {
  initialRunning: boolean;
  nobody: boolean;
}) {
  const t = useTranslations("live.sim");
  const te = useTranslations("errors");
  const [running, setRunning] = useState(initialRunning);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Имитацию могли включить или выключить командой pnpm sim — сверяемся раз в 10 с
  useEffect(() => {
    const id = setInterval(async () => {
      const r = await getSimulationStatus();
      if (r.ok) setRunning(r.running);
    }, 10_000);
    return () => clearInterval(id);
  }, []);

  function toggle() {
    setError(null);
    const next = !running;
    start(async () => {
      const r = await setSimulation(next);
      if (r.ok) setRunning(r.running);
      else setError(te(r.error as "generic"));
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={running}
        className={cn(
          "inline-flex h-10 items-center gap-3 rounded-full border py-1 pr-4 pl-1.5 text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-60",
          running
            ? "border-primary/40 bg-primary/10 text-primary"
            : "border-border bg-card-strong text-fg",
        )}
      >
        {/* Переключатель */}
        <span
          aria-hidden
          className={cn(
            "relative flex h-7 w-12 items-center rounded-full px-1 transition-colors",
            running ? "justify-end bg-primary" : "justify-start bg-fg/15",
          )}
        >
          <motion.span
            layout
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
            className="flex size-5 items-center justify-center rounded-full bg-white shadow"
          >
            {pending ? (
              <Loader2 className="size-3 animate-spin text-muted" />
            ) : (
              <Bot
                className={cn(
                  "size-3",
                  running ? "text-primary" : "text-muted",
                )}
              />
            )}
          </motion.span>
        </span>
        {running ? t("on") : t("off")}
      </button>
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : running && nobody ? (
        <span className="text-sm text-muted">{t("waiting")}</span>
      ) : null}
    </div>
  );
}
