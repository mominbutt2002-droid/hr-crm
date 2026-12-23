import { useTranslations } from "next-intl";
import type { Status } from "@/db/schema";
import { cn } from "@/lib/utils";

const dot: Record<Status, string> = {
  IN: "bg-st-in",
  OUT: "bg-st-out",
  OFF: "bg-st-off",
};

export function StatusBadge({
  status,
  className,
}: {
  status: Status;
  className?: string;
}) {
  const t = useTranslations("status");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card-strong px-3 py-1 text-xs font-medium",
        className,
      )}
    >
      <span className="relative flex size-2">
        {status === "IN" && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-st-in opacity-60" />
        )}
        <span
          className={cn(
            "relative inline-flex size-2 rounded-full",
            dot[status],
          )}
        />
      </span>
      {t(status)}
    </span>
  );
}
