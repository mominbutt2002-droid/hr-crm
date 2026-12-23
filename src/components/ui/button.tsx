import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "outline";

const variants: Record<Variant, string> = {
  primary:
    "btn-shine text-primary-fg shadow-lg shadow-primary/25 hover:brightness-110",
  ghost: "text-fg hover:bg-fg/5",
  outline: "glass text-fg hover:bg-card-strong",
};

export function buttonClass(variant: Variant = "primary", className?: string) {
  return cn(
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-medium",
    "transition-[transform,filter,background-color] duration-200 active:scale-[0.97]",
    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring",
    "disabled:pointer-events-none disabled:opacity-60",
    variants[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}
