"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  type GeoJSONSource,
  LngLatBounds,
  Marker,
  Map as MlMap,
  NavigationControl,
  Popup,
} from "maplibre-gl";
import { useEffect, useRef } from "react";
import {
  ensureMapWorker,
  MAP_STYLE_DARK,
  MAP_STYLE_LIGHT,
  pinElement,
  prefersDark,
  TASHKENT,
} from "@/components/map/config";
import type { LiveSnapshot } from "./service";

// MapLibre не понимает oklch — цвета статусов в hex
const OUT_COLOR = "#e0a030";
const TRAIL_COLOR = "#7c6cf0";

type Labels = { office: string; target: (n: string, label: string) => string };

/** Карта города: сотрудники «вне офиса», их маршрут и линия до адреса заявки. */
export function LiveMap({
  snap,
  labels,
  selectedId,
  onSelect,
}: {
  snap: LiveSnapshot;
  labels: Labels;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const readyRef = useRef(false);
  const markers = useRef(
    new Map<string, { marker: Marker; el: HTMLElement; anim?: number }>(),
  );
  const targets = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const latest = useRef(snap);
  const onSelectRef = useRef(onSelect);
  latest.current = snap;
  onSelectRef.current = onSelect;

  // Создаём карту один раз
  // biome-ignore lint/correctness/useExhaustiveDependencies: карта создаётся один раз, свежие данные — через ref
  useEffect(() => {
    if (!ref.current) return;
    ensureMapWorker();
    const office = latest.current.office;
    const map = new MlMap({
      container: ref.current,
      style: prefersDark() ? MAP_STYLE_DARK : MAP_STYLE_LIGHT,
      center: office ? [office.lng, office.lat] : TASHKENT,
      zoom: 12,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    if (office) {
      const el = pinElement("var(--primary)", labels.office);
      new Marker({ element: el })
        .setLngLat([office.lng, office.lat])
        .setPopup(
          new Popup({ offset: 18, closeButton: false }).setText(labels.office),
        )
        .addTo(map);
    }
    map.on("load", () => {
      map.addSource("trails", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("routes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "trails",
        type: "line",
        source: "trails",
        paint: {
          "line-color": TRAIL_COLOR,
          "line-width": 3,
          "line-opacity": 0.8,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      map.addLayer({
        id: "routes",
        type: "line",
        source: "routes",
        paint: {
          "line-color": OUT_COLOR,
          "line-width": 2,
          "line-dasharray": [2, 2],
        },
      });
      readyRef.current = true;
      draw(latest.current);
    });
    mapRef.current = map;
    const ms = markers.current;
    const ts = targets.current;
    return () => {
      for (const m of ms.values()) if (m.anim) cancelAnimationFrame(m.anim);
      ms.clear();
      ts.clear();
      readyRef.current = false;
      map.remove();
    };
  }, []);

  // Новый снимок — двигаем метки
  // biome-ignore lint/correctness/useExhaustiveDependencies: draw читает всё из ref
  useEffect(() => {
    if (readyRef.current) draw(snap);
  }, [snap, selectedId]);

  function draw(s: LiveSnapshot) {
    const map = mapRef.current;
    if (!map) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const outside = s.people.filter(
      (p) => p.status === "OUT" && p.position?.kind === "OUTDOOR",
    );
    const seen = new Set<string>();

    for (const p of outside) {
      if (p.position?.kind !== "OUTDOOR") continue;
      const to: [number, number] = [p.position.lng, p.position.lat];
      seen.add(p.id);
      let m = markers.current.get(p.id);
      if (!m) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "live-map-person";
        el.textContent = initials(p.name);
        el.title = p.name;
        el.setAttribute("aria-label", p.name);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectRef.current(p.id);
        });
        m = {
          marker: new Marker({ element: el }).setLngLat(to).addTo(map),
          el,
        };
        markers.current.set(p.id, m);
      } else {
        animate(m, to, reduce ? 0 : 2400);
      }
      m.el.dataset.selected = String(selectedId === p.id);
    }
    for (const [id, m] of markers.current) {
      if (!seen.has(id)) {
        m.marker.remove();
        markers.current.delete(id);
      }
    }

    // Адреса заявок
    const seenT = new Set<string>();
    for (const p of outside) {
      if (!p.target) continue;
      seenT.add(p.id);
      const ll: [number, number] = [p.target.lng, p.target.lat];
      const existing = targets.current.get(p.id);
      if (existing) existing.setLngLat(ll);
      else
        targets.current.set(
          p.id,
          new Marker({ element: pinElement(OUT_COLOR, p.target.label) })
            .setLngLat(ll)
            .setPopup(
              new Popup({ offset: 18, closeButton: false }).setText(
                labels.target(p.target.requestNumber, p.target.label),
              ),
            )
            .addTo(map),
        );
    }
    for (const [id, m] of targets.current) {
      if (!seenT.has(id)) {
        m.remove();
        targets.current.delete(id);
      }
    }

    (map.getSource("trails") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: outside
        .filter((p) => p.trail.length > 1)
        .map((p) => ({
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: p.trail },
        })),
    });
    (map.getSource("routes") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: outside
        .filter((p) => p.target && p.position?.kind === "OUTDOOR")
        .map((p) => ({
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [
              p.position?.kind === "OUTDOOR"
                ? [p.position.lng, p.position.lat]
                : [0, 0],
              [p.target?.lng ?? 0, p.target?.lat ?? 0],
            ],
          },
        })),
    });

    // Один раз подгоняем масштаб под офис, людей и адреса
    if (!fitted.current && (outside.length || s.office)) {
      const b = new LngLatBounds();
      if (s.office) b.extend([s.office.lng, s.office.lat]);
      for (const p of outside) {
        if (p.position?.kind === "OUTDOOR")
          b.extend([p.position.lng, p.position.lat]);
        if (p.target) b.extend([p.target.lng, p.target.lat]);
      }
      if (!b.isEmpty())
        map.fitBounds(b, { padding: 70, maxZoom: 15, duration: 0 });
      fitted.current = true;
    }
  }

  return (
    <div className="h-96 w-full overflow-hidden rounded-3xl border border-border">
      <div ref={ref} className="size-full" />
    </div>
  );
}

/** Плавный переход метки к новой точке (между шагами по 3 с). */
function animate(
  m: { marker: Marker; anim?: number },
  to: [number, number],
  ms: number,
) {
  if (m.anim) cancelAnimationFrame(m.anim);
  const from = m.marker.getLngLat();
  if (ms <= 0) {
    m.marker.setLngLat(to);
    return;
  }
  const start = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - start) / ms);
    m.marker.setLngLat([
      from.lng + (to[0] - from.lng) * k,
      from.lat + (to[1] - from.lat) * k,
    ]);
    if (k < 1) m.anim = requestAnimationFrame(step);
    else m.anim = undefined;
  };
  m.anim = requestAnimationFrame(step);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
