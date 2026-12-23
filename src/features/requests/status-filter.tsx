"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { REQUEST_STATUSES, type RequestStatus } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Фильтр по статусу: ссылки ?status=…, поэтому работает и без JavaScript. */
export function StatusFilter({
  active,
  counts,
}: {
  active?: RequestStatus;
  counts: Partial<Record<RequestStatus, number>>;
}) {
  const t = useTranslations();
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const items: { key?: RequestStatus; label: string; n: number }[] = [
    { label: t("requests.all"), n: total },
    ...REQUEST_STATUSES.map((s) => ({
      key: s,
      label: t(`reqStatus.${s}`),
      n: counts[s] ?? 0,
    })),
  ];
  return (
    <nav
      aria-label={t("requests.filter")}
      className="glass inline-flex flex-wrap gap-1 rounded-2xl p-1"
    >
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key ?? "all"}
            href={
              it.key ? `/admin/requests?status=${it.key}` : "/admin/requests"
            }
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
              on ? "text-primary-fg" : "text-muted hover:text-fg",
            )}
          >
            {on && (
              <motion.span
                layoutId="status-pill"
                className="absolute inset-0 -z-10 rounded-xl bg-primary"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            {it.label}
            <span
              className={cn(
                "ml-1.5 tabular-nums",
                on ? "opacity-80" : "opacity-60",
              )}
            >
              {it.n}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
