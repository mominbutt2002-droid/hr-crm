import { Plus } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { buttonClass } from "@/components/ui/button";
import { ClientForm } from "@/features/clients/client-form";
import { getClient } from "@/features/clients/queries";
import { listRequests } from "@/features/requests/queries";
import { RequestList } from "@/features/requests/request-list";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function ClientPage({
  params,
}: PageProps<"/[locale]/admin/clients/[id]">) {
  const { id } = await params;
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const [c, requests] = await Promise.all([
    getClient(id),
    listRequests({ clientId: id }),
  ]);
  if (!c) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Reveal>
        <p className="text-sm text-muted">{t("clients.form.editTitle")}</p>
        <h1 className="text-3xl font-bold tracking-tight">{c.name}</h1>
      </Reveal>
      <Reveal index={1}>
        <ClientForm
          clientId={c.id}
          defaults={{
            name: c.name,
            phone: c.phone ?? "",
            address: c.address ?? "",
            note: c.note ?? "",
            lat: c.lat ?? undefined,
            lng: c.lng ?? undefined,
          }}
        />
      </Reveal>
      <Reveal index={2} className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">{t("clients.requests")}</h2>
          <Link
            href={`/admin/requests/new?client=${c.id}`}
            className={buttonClass("outline", "h-10")}
          >
            <Plus className="size-4" /> {t("requests.add")}
          </Link>
        </div>
        <RequestList rows={requests} />
      </Reveal>
    </div>
  );
}
