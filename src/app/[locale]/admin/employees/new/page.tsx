import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/reveal";
import { EmployeeForm } from "@/features/employees/employee-form";
import { getFormOptions } from "@/features/employees/queries";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function NewEmployeePage({
  params,
}: PageProps<"/[locale]/admin/employees/new">) {
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const options = await getFormOptions();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Reveal>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("form.newTitle")}
        </h1>
      </Reveal>
      <Reveal index={1}>
        <EmployeeForm mode="create" options={options} />
      </Reveal>
    </div>
  );
}
