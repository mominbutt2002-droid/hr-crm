"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { REQUEST_STATUSES, type RequestStatus } from "@/db/schema";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { updateRequest } from "./actions";
import { requestTone } from "./request-status-badge";

type Option = { id: string; name: string; hint?: string | null };

/** Статус, ответственный и срок заявки. */
export function AssignPanel({
  number,
  status: initialStatus,
  assigneeId: initialAssignee,
  dueDate: initialDue,
  employees,
}: {
  number: string;
  status: RequestStatus;
  assigneeId: string;
  dueDate: string;
  employees: Option[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [assigneeId, setAssignee] = useState(initialAssignee);
  const [dueDate, setDue] = useState(initialDue);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  // Подсказка: выбор сотрудника для новой заявки сразу делает её «назначенной»
  function onAssignee(v: string) {
    setAssignee(v);
    if (v && status === "NEW") setStatus("ASSIGNED");
    if (!v && status === "ASSIGNED") setStatus("NEW");
  }

  const dirty =
    status !== initialStatus ||
    assigneeId !== initialAssignee ||
    dueDate !== initialDue;

  function save() {
    setMsg(null);
    start(async () => {
      const res = await updateRequest(number, { status, assigneeId, dueDate });
      if (res.ok) {
        setMsg({ ok: true, text: t("requests.saved") });
        router.refresh();
      } else {
        setMsg({
          ok: false,
          text: t(`errors.${res.error}` as "errors.generic"),
        });
      }
    });
  }

  return (
    <div className="glass space-y-5 rounded-3xl p-6">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          {t("requests.form.status")}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {REQUEST_STATUSES.map((s) => (
            <label
              key={s}
              className={cn(
                "relative cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-medium transition-colors",
                "has-focus-visible:ring-4 has-focus-visible:ring-ring",
                status === s
                  ? cn("border-transparent", requestTone[s])
                  : "border-border text-muted hover:text-fg",
              )}
            >
              <input
                type="radio"
                name="status"
                value={s}
                checked={status === s}
                onChange={() => setStatus(s)}
                className="sr-only"
              />
              {status === s && (
                <motion.span
                  layoutId="assign-status"
                  className="absolute inset-0 rounded-xl ring-2 ring-current"
                />
              )}
              {t(`reqStatus.${s}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("requests.form.assignee")} htmlFor="assignee">
        <select
          id="assignee"
          value={assigneeId}
          onChange={(e) => onAssignee(e.target.value)}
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
      <Field label={t("requests.form.due")} htmlFor="due">
        <input
          id="due"
          type="date"
          value={dueDate}
          onChange={(e) => setDue(e.target.value)}
          className={inputClass}
        />
      </Field>
      <AnimatePresence mode="wait">
        {msg && (
          <motion.p
            key={msg.text}
            role={msg.ok ? "status" : "alert"}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cn(
              "rounded-xl px-4 py-2.5 text-sm",
              msg.ok ? "bg-st-in/15 text-st-in" : "bg-danger/10 text-danger",
            )}
          >
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>
      <Button
        type="button"
        onClick={save}
        disabled={pending || !dirty}
        className="w-full"
      >
        {pending ? t("common.saving") : t("common.save")}
      </Button>
    </div>
  );
}
