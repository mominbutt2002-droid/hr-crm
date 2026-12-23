"use client";

import { useTranslations } from "next-intl";
import type { ZoneType } from "@/db/schema";
import { cn } from "@/lib/utils";
import { GENERATED_ASPECT } from "./geometry";
import { ZONE_STYLE } from "./zone-style";

const pct = (v: number) => `${v * 100}%`;

type CanvasProps = {
  aspect: { w: number; h: number };
  image: { src: string } | null;
  className?: string;
  children?: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "children">;

/**
 * Подложка плана: загруженная картинка или нарисованный пол со стенами.
 * Контейнер держит пропорции картинки, а всё внутри позиционируется в процентах —
 * поэтому на любом размере экрана места остаются там же.
 */
export function PlanCanvas({
  aspect,
  image,
  className,
  children,
  style,
  ref,
  ...rest
}: CanvasProps) {
  return (
    <div
      ref={ref}
      style={{ aspectRatio: `${aspect.w} / ${aspect.h}`, ...style }}
      className={cn(
        "relative w-full touch-none select-none overflow-hidden rounded-3xl border border-border bg-card-strong",
        className,
      )}
      {...rest}
    >
      {image ? (
        // biome-ignore lint/performance/noImgElement: картинка из своего API, размеры известны
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 size-full object-fill"
        />
      ) : (
        <GeneratedFloor />
      )}
      {children}
    </div>
  );
}

/** Пол, сетка и стены для плана без картинки. */
function GeneratedFloor() {
  const { w, h } = GENERATED_ASPECT;
  return (
    <svg
      role="presentation"
      aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <defs>
        <pattern
          id="floor-grid"
          width="40"
          height="40"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 40 0 L 0 0 0 40"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.07"
          />
        </pattern>
      </defs>
      <rect width={w} height={h} fill="url(#floor-grid)" className="text-fg" />
      {/* Внешние стены с проёмом входной двери снизу */}
      <path
        d={`M ${w * 0.47} ${h - 12} L 12 ${h - 12} L 12 12 L ${w - 12} 12 L ${w - 12} ${h - 12} L ${w * 0.53} ${h - 12}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="14"
        strokeLinejoin="round"
        className="text-fg"
      />
    </svg>
  );
}

export type ZoneShape = {
  id: string;
  type: ZoneType;
  label: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Прямоугольная зона с подписью. */
export function ZoneBox({
  zone,
  selected,
  draft,
  onPointerDown,
  children,
}: {
  zone: Omit<ZoneShape, "id"> & { id?: string };
  selected?: boolean;
  draft?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  children?: React.ReactNode;
}) {
  const t = useTranslations("zoneType");
  const { hue, icon: Icon } = ZONE_STYLE[zone.type];
  const isOpen = zone.type === "OPENSPACE";
  return (
    <div
      onPointerDown={onPointerDown}
      style={{
        left: pct(zone.x),
        top: pct(zone.y),
        width: pct(zone.w),
        height: pct(zone.h),
        background: `oklch(0.7 0.13 ${hue} / ${isOpen ? 0.07 : 0.16})`,
        borderColor: `oklch(0.62 0.16 ${hue} / ${selected ? 1 : 0.55})`,
      }}
      className={cn(
        "absolute rounded-xl border-2 transition-[box-shadow,border-color]",
        draft && "border-dashed",
        selected && "shadow-[0_0_0_4px_var(--ring)]",
      )}
    >
      <span
        className="pointer-events-none absolute left-2 top-1.5 inline-flex max-w-[calc(100%-1rem)] items-center gap-1.5 truncate text-[11px] font-semibold sm:text-xs"
        style={{ color: `oklch(0.55 0.17 ${hue})` }}
      >
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">{zone.label || t(zone.type)}</span>
      </span>
      {children}
    </div>
  );
}

export { pct };
