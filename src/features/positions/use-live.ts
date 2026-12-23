"use client";

import { useEffect, useState } from "react";
import type { LiveSnapshot } from "./service";

export type LiveConnection = "connecting" | "live" | "lost";

/** Подписка на поток /api/positions/stream: снимок «кто где» без перезагрузки страницы. */
export function useLiveSnapshot(initial: LiveSnapshot) {
  const [snap, setSnap] = useState(initial);
  const [conn, setConn] = useState<LiveConnection>("connecting");
  useEffect(() => {
    const es = new EventSource("/api/positions/stream");
    es.addEventListener("snapshot", (e) => {
      setSnap(JSON.parse((e as MessageEvent<string>).data) as LiveSnapshot);
      setConn("live");
    });
    es.onopen = () => setConn("live");
    // EventSource сам переподключается; пока нет связи — показываем это
    es.onerror = () => setConn("lost");
    return () => es.close();
  }, []);
  return { snap, conn };
}

/** Текущее время раз в секунду — для «обновлено N с назад». */
export function useTick(ms = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
