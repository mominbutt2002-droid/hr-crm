import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { buttonClass } from "@/components/ui/button";
import { REQUEST_STATUSES, type RequestStatus } from "@/db/schema";
import { countByStatus, listRequests } from "@/features/requests/queries";
import { RequestList } from "@/features/requests/request-list";
import { StatusFilter } from "@/features/requests/status-filter";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function RequestsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/requests">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const raw = (await searchParams).status;
  const status = REQUEST_STATUSES.find((s) => s === raw) as
    | RequestStatus
    | undefined;
  const [rows, counts] = await Promise.all([
    listRequests({ status }),
    countByStatus(),
  ]);

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {t("requests.title")}
          </h1>
          <p className="mt-1 text-muted">
            {t("requests.subtitle", { count: rows.length })}
          </p>
        </div>
        <Link href="/admin/requests/new" className={buttonClass("primary")}>
          <Plus className="size-4" /> {t("requests.add")}
        </Link>
      </Reveal>
      <Reveal index={1}>
        <StatusFilter active={status} counts={counts} />
      </Reveal>
      <RequestList key={status ?? "all"} rows={rows} />
    </div>
  );
}
