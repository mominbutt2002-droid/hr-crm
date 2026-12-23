import { setWorkerUrl } from "maplibre-gl";

// Бесплатные векторные тайлы OpenFreeMap — без регистрации и ключей.
export const MAP_STYLE_LIGHT = "https://tiles.openfreemap.org/styles/liberty";
export const MAP_STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";

// Центр Ташкента
export const TASHKENT: [number, number] = [69.2797, 41.3111];

export function prefersDark() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function pinElement(color = "var(--primary)", label?: string) {
  const el = document.createElement("div");
  el.className = "map-pin";
  el.style.setProperty("--pin", color);
  if (label) el.title = label;
  return el;
}

// Фоновый файл MapLibre лежит в public/vendor (копируется скриптом predev/prebuild)
let workerSet = false;
export function ensureMapWorker() {
  if (workerSet) return;
  setWorkerUrl("/vendor/maplibre-gl-worker.mjs");
  workerSet = true;
}
