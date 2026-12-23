"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  LngLatBounds,
  Marker,
  Map as MlMap,
  NavigationControl,
  Popup,
} from "maplibre-gl";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  ensureMapWorker,
  MAP_STYLE_DARK,
  MAP_STYLE_LIGHT,
  pinElement,
  prefersDark,
  TASHKENT,
} from "./config";

export type MapPoint = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  href?: string;
  color?: string;
};

/** Карта только для просмотра: точки клиентов или заявок. */
export function MapView({
  points,
  className,
  zoom = 11,
}: {
  points: MapPoint[];
  className?: string;
  zoom?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    ensureMapWorker();
    const map = new MlMap({
      container: ref.current,
      style: prefersDark() ? MAP_STYLE_DARK : MAP_STYLE_LIGHT,
      center: points[0] ? [points[0].lng, points[0].lat] : TASHKENT,
      zoom,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    for (const p of points) {
      const popup = new Popup({ offset: 18, closeButton: false }).setDOMContent(
        popupContent(p),
      );
      new Marker({ element: pinElement(p.color, p.title) })
        .setLngLat([p.lng, p.lat])
        .setPopup(popup)
        .addTo(map);
    }
    if (points.length > 1) {
      const b = new LngLatBounds();
      for (const p of points) b.extend([p.lng, p.lat]);
      map.fitBounds(b, { padding: 60, maxZoom: 14, duration: 0 });
    }
    return () => map.remove();
  }, [points, zoom]);

  return (
    <div
      className={cn(
        "h-72 w-full overflow-hidden rounded-3xl border border-border",
        className,
      )}
    >
      <div ref={ref} className="size-full" />
    </div>
  );
}

function popupContent(p: MapPoint) {
  const wrap = document.createElement("div");
  wrap.className = "map-popup";
  const title = document.createElement(p.href ? "a" : "strong");
  title.textContent = p.title;
  if (p.href) (title as HTMLAnchorElement).href = p.href;
  wrap.append(title);
  if (p.subtitle) {
    const sub = document.createElement("div");
    sub.textContent = p.subtitle;
    wrap.append(sub);
  }
  return wrap;
}
