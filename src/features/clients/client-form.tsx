"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Link, useRouter } from "@/i18n/navigation";
import { saveClient } from "./actions";
import { type ClientInput, clientSchema } from "./validation";

// Карта работает только в браузере
const MapPicker = dynamic(
  () => import("@/components/map/map-picker").then((m) => m.MapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="h-[23rem] animate-pulse rounded-2xl bg-card" />
    ),
  },
);

type Values = Omit<ClientInput, "lat" | "lng"> & { lat?: number; lng?: number };

export function ClientForm({
  clientId,
  defaults,
}: {
  clientId?: string;
  defaults?: Partial<Values>;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitted },
  } = useForm<Values>({
    resolver: zodResolver(clientSchema) as unknown as Resolver<Values>,
    defaultValues: {
      name: "",
      phone: "+998 ",
      address: "",
      note: "",
      ...defaults,
    },
  });
  const err = (key?: string) =>
    key ? t(`errors.${key}` as "errors.generic") : undefined;
  const [address, lat, lng] = watch(["address", "lat", "lng"]);

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    start(async () => {
      const res = await saveClient(clientId ?? null, values);
      if (res.ok) {
        router.push(`/admin/clients/${res.id}`);
        router.refresh();
        return;
      }
      if (
        res.field &&
        ["name", "phone", "address", "note"].includes(res.field)
      ) {
        setError(res.field as keyof Values, { message: res.error });
      } else setServerError(res.error);
    });
  });

  const pointError = errors.lat?.message ?? errors.lng?.message;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="glass grid gap-5 rounded-3xl p-6 sm:grid-cols-2 sm:p-8"
    >
      <Field
        label={t("clients.form.name")}
        htmlFor="name"
        error={err(errors.name?.message)}
      >
        <input
          id="name"
          {...register("name")}
          aria-invalid={!!errors.name}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("clients.form.phone")}
        htmlFor="phone"
        hint="+998 90 123-45-67"
        error={err(errors.phone?.message)}
      >
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          {...register("phone")}
          aria-invalid={!!errors.phone}
          className={inputClass}
        />
      </Field>
      <Field
        label={t("clients.form.address")}
        htmlFor="address"
        error={err(errors.address?.message)}
        className="sm:col-span-2"
      >
        <input
          id="address"
          {...register("address")}
          aria-invalid={!!errors.address}
          className={inputClass}
        />
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-1.5 text-sm font-medium">{t("clients.form.point")}</p>
        <MapPicker
          value={lat != null && lng != null ? { lat, lng } : null}
          onChange={(v) => {
            const opts = { shouldValidate: isSubmitted, shouldDirty: true };
            setValue("lat", v.lat, opts);
            setValue("lng", v.lng, opts);
          }}
          searchText={address}
          invalid={!!pointError}
        />
        {pointError && (
          <p role="alert" className="mt-1 text-xs text-danger">
            {err(pointError)}
          </p>
        )}
      </div>
      <Field
        label={t("clients.form.note")}
        htmlFor="note"
        error={err(errors.note?.message)}
        className="sm:col-span-2"
      >
        <textarea
          id="note"
          rows={3}
          {...register("note")}
          className={`${inputClass} h-auto py-3`}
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
        <Link href="/admin/clients" className={buttonClass("ghost")}>
          {t("common.cancel")}
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? t("common.saving") : t("common.save")}
        </Button>
      </div>
    </form>
  );
}
