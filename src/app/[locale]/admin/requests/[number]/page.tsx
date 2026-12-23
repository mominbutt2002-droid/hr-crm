import { CalendarPlus, CheckCircle2, MapPin, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ClientsMap } from "@/components/map/clients-map";
import { Reveal } from "@/components/reveal";
import { AssignPanel } from "@/features/requests/assign-panel";
import {
  assigneeOptions,
  getRequestByNumber,
} from "@/features/requests/queries";
import { RequestStatusBadge } from "@/features/requests/request-status-badge";
import { isOverdue, utcToDueDate } from "@/features/requests/rules";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function RequestPage({
  params,
}: PageProps<"/[locale]/admin/requests/[number]">) {
  const { number } = await params;
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const f = await getFormatter({ locale });
  const [r, employees] = await Promise.all([
    getRequestByNumber(number),
    assigneeOptions(),
  ]);
  if (!r) notFound();
  const overdue = isOverdue(r.dueAt, r.status);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <Reveal>
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-sm text-muted">{r.number}</code>
            <RequestStatusBadge status={r.status} />
            {overdue && (
              <span className="text-xs font-semibold text-danger">
                {t("requests.overdue")}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">{r.title}</h1>
        </Reveal>
        <Reveal index={1} className="glass space-y-4 rounded-3xl p-6">
          <p className="whitespace-pre-line leading-relaxed">{r.description}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CalendarPlus className="size-4" />
              {t("requests.created")}:{" "}
              {f.dateTime(r.createdAt, { dateStyle: "medium" })}
            </span>
            {r.closedAt && (
              <span className="inline-flex items-center gap-1.5 text-st-in">
                <CheckCircle2 className="size-4" />
                {t("requests.closed")}:{" "}
                {f.dateTime(r.closedAt, { dateStyle: "medium" })}
              </span>
            )}
          </div>
        </Reveal>
        <Reveal index={2} className="glass space-y-3 rounded-3xl p-6">
          <h2 className="font-semibold">
            <Link
              href={`/admin/clients/${r.clientId}`}
              className="hover:text-primary"
            >
              {r.clientName}
            </Link>
          </h2>
          <p className="flex items-center gap-2 text-sm text-muted">
            <Phone className="size-4" />
            <a
              href={`tel:${r.clientPhone?.replace(/[^\d+]/g, "")}`}
              className="hover:text-fg"
            >
              {r.clientPhone}
            </a>
          </p>
          <p className="flex items-start gap-2 text-sm text-muted">
            <MapPin className="mt-0.5 size-4 shrink-0" /> {r.clientAddress}
          </p>
          {r.lat != null && r.lng != null && (
            <ClientsMap
              className="h-64"
              points={[
                {
                  id: r.clientId,
                  lat: r.lat,
                  lng: r.lng,
                  title: r.clientName,
                  subtitle: r.clientAddress ?? undefined,
                },
              ]}
            />
          )}
        </Reveal>
      </div>
      <Reveal index={1} className="lg:sticky lg:top-24 lg:self-start">
        <AssignPanel
          key={`${r.status}-${r.assigneeId}-${utcToDueDate(r.dueAt)}`}
          number={r.number}
          status={r.status}
          assigneeId={r.assigneeId ?? ""}
          dueDate={utcToDueDate(r.dueAt)}
          employees={employees.map((e) => ({
            id: e.id,
            name: e.name,
            hint: e.position,
          }))}
        />
      </Reveal>
    </div>
  );
}
