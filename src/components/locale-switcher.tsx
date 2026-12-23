"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export function LocaleSwitcher() {
  const t = useTranslations("common");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <fieldset className="glass flex rounded-xl p-1 text-xs font-semibold">
      <legend className="sr-only">{t("language")}</legend>
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          disabled={pending}
          aria-pressed={l === locale}
          onClick={() => start(() => router.replace(pathname, { locale: l }))}
          className={cn(
            "rounded-lg px-2.5 py-1.5 uppercase transition-colors",
            l === locale
              ? "bg-primary text-primary-fg"
              : "text-muted hover:text-fg",
          )}
        >
          {l}
        </button>
      ))}
    </fieldset>
  );
}
