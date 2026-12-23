import { useTranslations } from "next-intl";
import type { RequestStatus } from "@/db/schema";
import { cn } from "@/lib/utils";

export const requestTone: Record<RequestStatus, string> = {
  NEW: "bg-accent/15 text-accent",
  ASSIGNED: "bg-primary/15 text-primary",
  IN_PROGRESS: "bg-st-out/20 text-st-out",
  DONE: "bg-st-in/15 text-st-in",
};

export function RequestStatusBadge({
  status,
  className,
}: {
  status: RequestStatus;
  className?: string;
}) {
  const t = useTranslations("reqStatus");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        requestTone[status],
        className,
      )}
    >
      {t(status)}
    </span>
  );
}
