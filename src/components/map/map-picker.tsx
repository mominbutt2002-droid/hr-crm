"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Search } from "lucide-react";
import { Marker, Map as MlMap, NavigationControl } from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import {
  ensureMapWorker,
  MAP_STYLE_DARK,
  MAP_STYLE_LIGHT,
  pinElement,
  prefersDark,
  TASHKENT,
} from "./config";

export type LatLng = { lat: number; lng: number };

/**
 * Выбор точки на карте: клик или перетаскивание метки.
 * Поиск адреса — Nominatim (OpenStreetMap), бесплатно и без ключа,
 * только по нажатию кнопки (правила сервиса запрещают автодополнение).
 */
export function MapPicker({
  value,
  onChange,
  searchText,
  invalid,
}: {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  searchText?: string;
  invalid?: boolean;
}) {
  const t = useTranslations("map");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "notFound" | "error">(
    "idle",
  );

  // Создаём карту один раз
  // biome-ignore lint/correctness/useExhaustiveDependencies: начальная точка берётся только при создании
  useEffect(() => {
    if (!ref.current) return;
    ensureMapWorker();
    const map = new MlMap({
      container: ref.current,
      style: prefersDark() ? MAP_STYLE_DARK : MAP_STYLE_LIGHT,
      center: value ? [value.lng, value.lat] : TASHKENT,
      zoom: value ? 15 : 11,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.getCanvas().style.cursor = "crosshair";
    map.on("click", (e) =>
      onChangeRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng }),
    );
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Метка следует за значением
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const m = new Marker({ element: pinElement(), draggable: true })
        .setLngLat([value.lng, value.lat])
        .addTo(map);
      m.on("dragend", () => {
        const p = m.getLngLat();
        onChangeRef.current({ lat: p.lat, lng: p.lng });
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLngLat([value.lng, value.lat]);
    }
  }, [value]);

  async function search() {
    const q = (query || searchText || "").trim();
    if (!q) return;
    setState("loading");
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set(
        "q",
        q.toLowerCase().includes("ташкент") ||
          q.toLowerCase().includes("toshkent")
          ? q
          : `${q}, Ташкент`,
      );
      url.searchParams.set("countrycodes", "uz");
      url.searchParams.set("limit", "1");
      url.searchParams.set("accept-language", locale);
      const res = await fetch(url);
      const [hit] = (await res.json()) as { lat: string; lon: string }[];
      if (!hit) {
        setState("notFound");
        return;
      }
      const v = { lat: Number(hit.lat), lng: Number(hit.lon) };
      onChangeRef.current(v);
      mapRef.current?.flyTo({ center: [v.lng, v.lat], zoom: 16 });
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
          placeholder={searchText || t("searchPlaceholder")}
          aria-label={t("search")}
          className={inputClass}
        />
        <button
          type="button"
          onClick={search}
          disabled={state === "loading"}
          className="glass inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-medium hover:bg-card-strong disabled:opacity-60"
        >
          <Search className="size-4" />
          <span className="hidden sm:inline">{t("search")}</span>
        </button>
      </div>
      {/* Меняющиеся классы — только на обёртке: MapLibre сам добавляет классы своему контейнеру */}
      <div
        className={cn(
          "h-80 w-full overflow-hidden rounded-2xl border",
          invalid ? "border-danger" : "border-border",
        )}
      >
        <div ref={ref} className="size-full" />
      </div>
      <p
        className={cn(
          "text-xs",
          state === "notFound" || state === "error"
            ? "text-danger"
            : "text-muted",
        )}
      >
        {state === "notFound"
          ? t("notFound")
          : state === "error"
            ? t("searchError")
            : value
              ? t("picked", {
                  lat: value.lat.toFixed(5),
                  lng: value.lng.toFixed(5),
                })
              : t("hint")}
      </p>
    </div>
  );
}
