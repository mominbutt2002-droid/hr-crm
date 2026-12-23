"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function NavLinks({
  items,
}: {
  items: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // На узком экране меню прокручивается — показываем активный пункт
  // biome-ignore lint/correctness/useExhaustiveDependencies: прокручиваем при смене страницы
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  const active = (href: string) =>
    href === items[0]?.href ? pathname === href : pathname.startsWith(href);
  return (
    <nav
      ref={navRef}
      className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1"
    >
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={active(it.href) ? "page" : undefined}
          className={cn(
            "relative shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            active(it.href) ? "text-fg" : "text-muted hover:text-fg",
          )}
        >
          {active(it.href) && (
            <motion.span
              layoutId="nav-pill"
              className="absolute inset-0 -z-10 rounded-lg bg-fg/[0.07]"
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
            />
          )}
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
