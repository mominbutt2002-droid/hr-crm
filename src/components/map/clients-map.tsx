"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "./map-view";

// Карта работает только в браузере (WebGL), поэтому без серверного рендера
const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="h-80 w-full animate-pulse rounded-3xl bg-card" />
  ),
});

export function ClientsMap({
  points,
  className,
}: {
  points: MapPoint[];
  className?: string;
}) {
  return <MapView points={points} className={className ?? "h-80"} />;
}
