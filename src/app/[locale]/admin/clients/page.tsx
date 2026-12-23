import { MapPin, Phone, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ClientsMap } from "@/components/map/clients-map";
import { Reveal } from "@/components/reveal";
import { buttonClass } from "@/components/ui/button";
import { listClients } from "@/features/clients/queries";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function ClientsPage({
  params,
}: PageProps<"/[locale]/admin/clients">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const rows = await listClients();

  return (
    <div className="space-y-6">
      <Reveal className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {t("clients.title")}
          </h1>
          <p className="mt-1 text-muted">
            {t("clients.subtitle", { count: rows.length })}
          </p>
        </div>
        <Link href="/admin/clients/new" className={buttonClass("primary")}>
          <Plus className="size-4" /> {t("clients.add")}
        </Link>
      </Reveal>

      {rows.length > 0 && (
        <Reveal index={1}>
          <ClientsMap
            points={rows
              .filter((c) => c.lat != null && c.lng != null)
              .map((c) => ({
                id: c.id,
                lat: c.lat as number,
                lng: c.lng as number,
                title: c.name,
                subtitle: c.address ?? undefined,
                href: `/${locale}/admin/clients/${c.id}`,
              }))}
          />
        </Reveal>
      )}

      {rows.length === 0 ? (
        <p className="glass rounded-2xl p-8 text-center text-muted">
          {t("clients.empty")}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((c, i) => (
            <Reveal as="li" key={c.id} index={i + 2}>
              <Link
                href={`/admin/clients/${c.id}`}
                className="glass block h-full rounded-2xl p-5 transition-colors hover:bg-card-strong"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold">{c.name}</h2>
                  {c.openRequests > 0 && (
                    <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {t("clients.openRequests", { count: c.openRequests })}
                    </span>
                  )}
                </div>
                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                  <Phone className="size-4 shrink-0" /> {c.phone}
                </p>
                <p className="mt-1 flex items-start gap-2 text-sm text-muted">
                  <MapPin className="mt-0.5 size-4 shrink-0" /> {c.address}
                </p>
              </Link>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}
