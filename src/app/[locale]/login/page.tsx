import { Building2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Aurora } from "@/components/aurora";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Reveal } from "@/components/reveal";
import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  params,
}: PageProps<"/[locale]/login">) {
  const locale = (await params).locale as Locale;
  const user = await getCurrentUser();
  if (user)
    redirect({ href: user.role === "ADMIN" ? "/admin" : "/me", locale });
  const t = await getTranslations({ locale });

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-12">
      <Aurora />
      <div className="absolute right-4 top-4">
        <LocaleSwitcher />
      </div>
      <div className="w-full max-w-md">
        <Reveal className="mb-8 flex flex-col items-center text-center">
          <span className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-2xl shadow-primary/40">
            <Building2 className="size-7" />
          </span>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
            {t("common.studio")}
          </p>
          <h1 className="mt-2 bg-linear-to-br from-fg to-fg/60 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl">
            {t("login.title")}
          </h1>
          <p className="mt-2 text-sm text-muted">{t("login.subtitle")}</p>
        </Reveal>
        <Reveal index={2}>
          <LoginForm />
        </Reveal>
        <Reveal index={4}>
          <p className="mt-6 text-center text-xs text-muted">
            {t("login.noAccount")}
          </p>
        </Reveal>
      </div>
    </div>
  );
}
