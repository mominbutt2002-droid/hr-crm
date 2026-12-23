"use client";

import { MapPinOff, Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/**
 * Телефон сотрудника как датчик: пока он «вне офиса», браузер (с его согласия)
 * присылает координаты в /api/positions не чаще раза в `intervalSec`.
 * Сервер сам проверяет, что рабочий день открыт и точка — своя.
 */
export function PhoneReporter({
  employeeId,
  intervalSec,
}: {
  employeeId: string;
  intervalSec: number;
}) {
  const t = useTranslations("live.phone");
  const [state, setState] = useState<
    "starting" | "recording" | "denied" | "unsupported"
  >("starting");
  const lastSent = useRef(0);

  useEffect(() => {
    if (!navigator.geolocation) {
      setState("unsupported");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setState("recording");
        const now = Date.now();
        if (now - lastSent.current < intervalSec * 1000) return;
        lastSent.current = now;
        void fetch("/api/positions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "PHONE",
            positions: [
              {
                kind: "OUTDOOR",
                employeeId,
                lat: p.coords.latitude,
                lng: p.coords.longitude,
                accuracy: p.coords.accuracy,
                at: new Date(p.timestamp).toISOString(),
              },
            ],
          }),
        }).catch(() => {
          lastSent.current = 0; // нет сети — попробуем со следующей точкой
        });
      },
      (err) =>
        setState(err.code === err.PERMISSION_DENIED ? "denied" : "starting"),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [employeeId, intervalSec]);

  const ok = state === "recording" || state === "starting";
  return (
    <output
      className={
        ok
          ? "flex items-center gap-2 rounded-xl bg-st-out/15 px-4 py-2.5 text-sm text-st-out"
          : "flex items-center gap-2 rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger"
      }
    >
      {ok ? (
        <Navigation className="size-4 animate-pulse" />
      ) : (
        <MapPinOff className="size-4" />
      )}
      {t(state)}
    </output>
  );
}
