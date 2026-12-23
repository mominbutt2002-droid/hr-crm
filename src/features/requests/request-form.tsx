"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Link, useRouter } from "@/i18n/navigation";
import { createRequest } from "./actions";
import { type CreateRequestInput, createRequestSchema } from "./validation";

type Option = { id: string; name: string; hint?: string | null };

export function RequestForm({
  clients,
  employees,
  defaultClientId,
}: {
  clients: Option[];
  employees: Option[];
  defaultClientId?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateRequestInput>({
    resolver: zodResolver(
      createRequestSchema,
    ) as unknown as Resolver<CreateRequestInput>,
    defaultValues: {
      clientId: defaultClientId ?? "",
      title: "",
      description: "",
      assigneeId: "",
      dueDate: "",
    },
  });
  const err = (key?: string) =>
    key ? t(`errors.${key}` as "errors.generic") : undefined;

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    start(async () => {
      const res = await createRequest(values);
      if (res.ok) {
        router.push(`/admin/requests/${res.number}`);
        router.refresh();
        return;
      }
      if (res.field && res.field in values)
        setError(res.field as keyof CreateRequestInput, { message: res.error });
      else setServerError(res.error);
    });
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="glass grid gap-5 rounded-3xl p-6 sm:grid-cols-2 sm:p-8"
    >
      <Field
        label={t("requests.form.client")}
        htmlFor="clientId"
        error={err(errors.clientId?.message)}
        className="sm:col-span-2"
      >
        <select
          id="clientId"
          {...register("clientId")}
          aria-invalid={!!errors.clientId}
          className={inputClass}
        >
          <option value="">{t("requests.form.chooseClient")}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.hint ? ` — ${c.hint}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={t("requests.form.title")}
        htmlFor="title"
        error={err(errors.title?.message)}
        className="sm:col-span-2"
      >
        <input
          id="title"
          {...register("title")}
          aria-invalid={!!errors.title}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("requests.form.description")}
        htmlFor="description"
        error={err(errors.description?.message)}
        className="sm:col-span-2"
      >
        <textarea
          id="description"
          rows={4}
          {...register("description")}
          aria-invalid={!!errors.description}
          className={`${inputClass} h-auto py-3`}
        />
      </Field>
      <Field
        label={t("requests.form.assignee")}
        htmlFor="assigneeId"
        hint={t("requests.form.assigneeHint")}
        error={err(errors.assigneeId?.message)}
      >
        <select
          id="assigneeId"
          {...register("assigneeId")}
          className={inputClass}
        >
          <option value="">{t("requests.noAssignee")}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.hint ? ` — ${e.hint}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={t("requests.form.due")}
        htmlFor="dueDate"
        error={err(errors.dueDate?.message)}
      >
        <input
          id="dueDate"
          type="date"
          {...register("dueDate")}
          className={inputClass}
        />
      </Field>
      <AnimatePresence>
        {serverError && (
          <motion.p
            role="alert"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger sm:col-span-2"
          >
            {err(serverError)}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex justify-end gap-3 sm:col-span-2">
        <Link href="/admin/requests" className={buttonClass("ghost")}>
          {t("common.cancel")}
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("requests.form.create")}
        </Button>
      </div>
    </form>
  );
}
