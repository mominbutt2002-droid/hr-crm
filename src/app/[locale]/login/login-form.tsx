"use client";

import { AnimatePresence, motion, useAnimate } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const t = useTranslations("login");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [scope, animate] = useAnimate<HTMLFormElement>();
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const { error } = await authClient.signIn.username({
        username: String(fd.get("username") ?? "").trim(),
        password: String(fd.get("password") ?? ""),
      });
      if (error) {
        setError(t("error"));
        animate(
          scope.current,
          { x: [0, -10, 10, -6, 6, 0] },
          { duration: 0.4 },
        );
        return;
      }
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <motion.form
      ref={scope}
      onSubmit={onSubmit}
      className="glass flex flex-col gap-5 rounded-3xl p-6 sm:p-8"
    >
      <Field label={t("username")} htmlFor="username">
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          aria-invalid={!!error}
          className={inputClass}
        />
      </Field>
      <Field label={t("password")} htmlFor="password">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={!!error}
          className={inputClass}
        />
      </Field>
      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <Button type="submit" disabled={pending} className="mt-1 h-12 text-base">
        {pending ? t("submitting") : t("submit")}
      </Button>
    </motion.form>
  );
}
