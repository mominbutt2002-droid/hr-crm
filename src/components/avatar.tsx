import { cn } from "@/lib/utils";

/** Аватар из инициалов с цветом, зависящим от seed. Без внешних сервисов. */
export function Avatar({
  name,
  seed,
  className,
}: {
  name: string;
  seed?: string | null;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  let h = 0;
  for (const ch of seed ?? name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold text-white shadow-md",
        className,
      )}
      style={{
        background: `linear-gradient(135deg, oklch(0.65 0.17 ${h}), oklch(0.55 0.2 ${(h + 50) % 360}))`,
      }}
    >
      {initials}
    </span>
  );
}
