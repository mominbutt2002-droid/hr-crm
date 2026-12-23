import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ViewTransition } from "react";
import { Avatar } from "@/components/avatar";
import { Reveal } from "@/components/reveal";
import { EmployeeForm } from "@/features/employees/employee-form";
import { getEmployee, getFormOptions } from "@/features/employees/queries";
import type { Locale } from "@/i18n/routing";
import { requireRole } from "@/lib/session";

export default async function EditEmployeePage({
  params,
}: PageProps<"/[locale]/admin/employees/[id]">) {
  const { id } = await params;
  const locale = (await params).locale as Locale;
  await requireRole(locale, "ADMIN");
  const t = await getTranslations({ locale });
  const [emp, options] = await Promise.all([getEmployee(id), getFormOptions()]);
  if (!emp) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Reveal className="flex items-center gap-4">
        <Avatar
          name={emp.fullName}
          seed={emp.avatarSeed}
          className="size-14 rounded-2xl text-lg"
        />
        <div>
          <p className="text-sm text-muted">{t("form.editTitle")}</p>
          <ViewTransition
            name={`employee-${emp.id}`}
            share="morph"
            default="none"
          >
            <h1 className="text-3xl font-bold tracking-tight">
              {emp.fullName}
            </h1>
          </ViewTransition>
        </div>
      </Reveal>
      <Reveal index={1}>
        <EmployeeForm
          mode="edit"
          employeeId={emp.id}
          options={options}
          defaults={{
            fullName: emp.fullName,
            position: emp.position,
            username: emp.username ?? "",
            departmentId: emp.departmentId ?? "",
            deskId: emp.deskId ?? "",
            isActive: emp.isActive,
            password: "",
          }}
        />
      </Reveal>
    </div>
  );
}
