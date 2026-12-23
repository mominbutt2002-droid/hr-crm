import { cn } from "@/lib/utils";

export const inputClass = cn(
  "h-11 w-full rounded-xl border border-border bg-card-strong px-4 text-sm text-fg",
  "placeholder:text-muted transition-shadow duration-200",
  "focus:outline-none focus:ring-4 focus:ring-ring",
  "aria-invalid:border-danger aria-invalid:ring-danger/20",
);

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
