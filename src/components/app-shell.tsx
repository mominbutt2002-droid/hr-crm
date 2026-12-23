import { Building2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ViewTransition } from "react";
import type { CurrentUser } from "@/lib/session";
import { Aurora } from "./aurora";
import { LocaleSwitcher } from "./locale-switcher";
import { LogoutButton } from "./logout-button";
import { NavLinks } from "./nav-links";

export async function AppShell({
  user,
  nav,
  children,
}: {
  user: CurrentUser;
  nav: { href: string; label: string }[];
  children: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <div className="min-h-dvh">
      <Aurora />
      <header
        style={{ viewTransitionName: "site-header" }}
        className="sticky top-0 z-20 border-b border-border bg-card/70 backdrop-blur-xl"
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-fg shadow-lg shadow-primary/30">
              <Building2 className="size-5" />
            </span>
            <span className="hidden lg:inline">{t("common.appName")}</span>
          </div>
          <NavLinks items={nav} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div className="hidden whitespace-nowrap text-right text-xs leading-tight xl:block">
              <div className="font-medium">{user.name}</div>
              <div className="text-muted">{t(`roles.${user.role}`)}</div>
            </div>
            <LocaleSwitcher />
            <LogoutButton />
          </div>
        </div>
      </header>
      <ViewTransition>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </ViewTransition>
    </div>
  );
}
