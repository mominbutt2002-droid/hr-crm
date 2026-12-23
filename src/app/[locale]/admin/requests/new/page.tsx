import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { clientOptions } from "@/features/clients/queries";
import { assigneeOptions } from "@/features/requests/queries";
import { RequestForm } from "@/features/requests/request-form";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function NewRequestPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/requests/new">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const client = (await searchParams).client;
  const [clients, employees] = await Promise.all([
    clientOptions(),
    assigneeOptions(),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("requests.form.newTitle")}
        </h1>
      </Reveal>
      <Reveal index={1}>
        <RequestForm
          clients={clients.map((c) => ({
            id: c.id,
            name: c.name,
            hint: c.address,
          }))}
          employees={employees.map((e) => ({
            id: e.id,
            name: e.name,
            hint: e.position,
          }))}
          defaultClientId={typeof client === "string" ? client : undefined}
        />
      </Reveal>
    </div>
  );
}
