"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { createEmployee, updateEmployee } from "./actions";
import type { FormOptions } from "./queries";
import {
  type CreateEmployeeInput,
  createEmployeeSchema,
  updateEmployeeSchema,
} from "./validation";

type Values = CreateEmployeeInput;

export function EmployeeForm({
  mode,
  employeeId,
  defaults,
  options,
}: {
  mode: "create" | "edit";
  employeeId?: string;
  defaults?: Partial<Values>;
  options: FormOptions;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(
      mode === "create" ? createEmployeeSchema : updateEmployeeSchema,
    ) as unknown as Resolver<Values>,
    defaultValues: {
      fullName: "",
      position: "",
      departmentId: "",
      username: "",
      password: "",
      deskId: "",
      isActive: true,
      ...defaults,
    },
  });

  // Коды ошибок из zod/сервера переводим через messages → errors.*
  const err = (key?: string) =>
    key ? t(`errors.${key}` as "errors.generic") : undefined;

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    start(async () => {
      const res =
        mode === "create"
          ? await createEmployee(values)
          : await updateEmployee(employeeId ?? "", values);
      if (res.ok) {
        router.push("/admin/employees");
        router.refresh();
        return;
      }
      if (res.field && res.field in values) {
        setError(res.field as keyof Values, { message: res.error });
      } else {
        setServerError(res.error);
      }
    });
  });

  return (
    <form
      onSubmit={onSubmit}
      className="glass grid gap-5 rounded-3xl p-6 sm:grid-cols-2 sm:p-8"
      noValidate
    >
      <Field
        label={t("form.fullName")}
        htmlFor="fullName"
        error={err(errors.fullName?.message)}
      >
        <input
          id="fullName"
          {...register("fullName")}
          aria-invalid={!!errors.fullName}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("form.position")}
        htmlFor="position"
        error={err(errors.position?.message)}
      >
        <input
          id="position"
          {...register("position")}
          aria-invalid={!!errors.position}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("form.username")}
        htmlFor="username"
        hint={t("form.usernameHint")}
        error={err(errors.username?.message)}
      >
        <input
          id="username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          {...register("username")}
          aria-invalid={!!errors.username}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("form.password")}
        htmlFor="password"
        hint={
          mode === "create"
            ? t("form.passwordHintNew")
            : t("form.passwordHintEdit")
        }
        error={err(errors.password?.message)}
      >
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          {...register("password")}
          aria-invalid={!!errors.password}
          className={inputClass}
        />
      </Field>
      <Field label={t("form.department")} htmlFor="departmentId">
        <select
          id="departmentId"
          {...register("departmentId")}
          className={inputClass}
        >
          <option value="">{t("form.noDepartment")}</option>
          {options.departments.map((d) => (
            <option key={d.id} value={d.id}>
              {locale === "uz" ? d.nameUz : d.nameRu}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={t("form.desk")}
        htmlFor="deskId"
        error={err(errors.deskId?.message)}
      >
        <select
          id="deskId"
          {...register("deskId")}
          aria-invalid={!!errors.deskId}
          className={inputClass}
        >
          <option value="">{t("form.noDesk")}</option>
          {options.desks.map((d) => {
            const takenByOther = !!d.occupantId && d.occupantId !== employeeId;
            return (
              <option key={d.id} value={d.id} disabled={takenByOther}>
                {d.code}
                {d.pcNumber ? ` · ${d.pcNumber}` : ""}
                {takenByOther
                  ? ` — ${t("form.deskTakenBy", { name: d.occupantName ?? "" })}`
                  : ""}
              </option>
            );
          })}
        </select>
      </Field>
      {mode === "edit" && (
        <label className="flex cursor-pointer items-center gap-3 text-sm sm:col-span-2">
          <input
            type="checkbox"
            {...register("isActive")}
            className="size-5 accent-(--primary)"
          />
          {t("form.isActive")}
        </label>
      )}
      <AnimatePresence>
        {serverError && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger sm:col-span-2"
          >
            {err(serverError)}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex flex-wrap justify-end gap-3 sm:col-span-2">
        <Link href="/admin/employees" className={cn(buttonClass("ghost"))}>
          {t("common.cancel")}
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("common.save")}
        </Button>
      </div>
    </form>
  );
}
