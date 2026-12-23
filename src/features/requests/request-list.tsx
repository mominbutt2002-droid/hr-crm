import { AlertTriangle, CalendarClock, MapPin } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { Reveal } from "@/components/reveal";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { RequestRow } from "./queries";
import { RequestStatusBadge } from "./request-status-badge";
import { isOverdue } from "./rules";

export function RequestList({
  rows,
  showClient = true,
}: {
  rows: RequestRow[];
  showClient?: boolean;
}) {
  const t = useTranslations("requests");
  const f = useFormatter();
  if (rows.length === 0)
    return (
      <p className="glass rounded-2xl p-8 text-center text-muted">
        {t("empty")}
      </p>
    );

  return (
    <ul className="grid gap-3">
      {rows.map((r, i) => {
        const overdue = isOverdue(r.dueAt, r.status);
        return (
          <Reveal as="li" key={r.id} index={i}>
            <Link
              href={`/admin/requests/${r.number}`}
              className={cn(
                "glass grid gap-3 rounded-2xl p-4 transition-colors hover:bg-card-strong sm:grid-cols-[1fr_auto] sm:items-center",
                overdue && "ring-1 ring-danger/40",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-xs text-muted">
                    {r.number}
                  </code>
                  <RequestStatusBadge status={r.status} />
                  {overdue && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
                      <AlertTriangle className="size-3.5" /> {t("overdue")}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 truncate font-semibold">{r.title}</div>
                {showClient && (
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted">
                    <MapPin className="size-3.5 shrink-0" />
                    {r.clientName} · {r.clientAddress}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm">
                {r.dueAt && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5",
                      overdue ? "text-danger" : "text-muted",
                    )}
                  >
                    <CalendarClock className="size-4" />
                    {f.dateTime(r.dueAt, { day: "numeric", month: "short" })}
                  </span>
                )}
                {r.assigneeName ? (
                  <span className="inline-flex items-center gap-2">
                    <Avatar
                      name={r.assigneeName}
                      seed={r.assigneeSeed}
                      className="size-7 rounded-xl text-[10px]"
                    />
                    <span className="hidden md:inline">{r.assigneeName}</span>
                  </span>
                ) : (
                  <span className="text-muted">{t("noAssignee")}</span>
                )}
              </div>
            </Link>
          </Reveal>
        );
      })}
    </ul>
  );
}
