import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { ClientForm } from "@/features/clients/client-form";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function NewClientPage({
  params,
}: PageProps<"/[locale]/admin/clients/new">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("clients.form.newTitle")}
        </h1>
      </Reveal>
      <Reveal index={1}>
        <ClientForm />
      </Reveal>
    </div>
  );
}
