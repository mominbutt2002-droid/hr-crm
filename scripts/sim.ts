// Имитация движения сотрудников.
//   pnpm sim on      — включить (работает в фоне)
//   pnpm sim off     — выключить
//   pnpm sim status  — включена ли
//   pnpm sim run     — запустить в этом окне (Ctrl+C — остановить)
//
// Программа не пишет в базу напрямую: она, как и настоящие датчики или телефон,
// берёт обстановку и отправляет точки в одно место — /api/positions.
import { rmSync } from "node:fs";
import { rng } from "../src/features/office/geometry";
import {
  geoStepToward,
  type IndoorAgent,
  indoorTick,
  type LatLng,
  randomPointIn,
  wanderStep,
} from "../src/features/positions/sim-math";
import {
  readSimPid,
  SIM_PID_FILE,
  simRunningPid,
  startSim,
  stopSim,
} from "../src/lib/sim-control";

const BASE =
  process.env.SIM_BASE_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000";
const TOKEN = process.env.POSITIONS_TOKEN ?? "";
const INTERVAL_MS = Number(process.env.SIM_INTERVAL_MS) || 3000;
// Скорость в городе за один шаг (3 с). По умолчанию ускорено, чтобы поездку было видно за пару минут.
const CITY_STEP_M = Number(process.env.SIM_CITY_STEP_M) || 120;

function on() {
  const r = startSim();
  if (!r.ok) {
    console.error(
      r.error === "noToken"
        ? "Нет POSITIONS_TOKEN в .env.local (не короче 16 символов). См. .env.example."
        : "Не удалось запустить имитацию.",
    );
    process.exit(1);
  }
  if (r.already) {
    console.log(`Имитация уже включена (процесс ${r.pid}).`);
    return;
  }
  console.log(
    `Имитация включена: шаг каждые ${INTERVAL_MS / 1000} с, сервер ${BASE}.`,
  );
  console.log("Журнал: data/sim.log. Выключить: pnpm sim off");
}

function off() {
  console.log(stopSim() ? "Имитация выключена." : "Имитация уже выключена.");
}

function status() {
  const pid = simRunningPid();
  console.log(
    pid ? `Имитация включена (процесс ${pid}).` : "Имитация выключена.",
  );
}

// ─── Сама имитация ───

type Snapshot = {
  office: { lat: number; lng: number } | null;
  zones: {
    id: string;
    type: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }[];
  people: {
    id: string;
    name: string;
    status: "IN" | "OUT" | "OFF";
    desk: { x: number; y: number } | null;
    position:
      | { kind: "INDOOR"; x: number; y: number }
      | { kind: "OUTDOOR"; lat: number; lng: number }
      | null;
    target: { lat: number; lng: number } | null;
  }[];
};

type Agent =
  | { status: "IN"; indoor: IndoorAgent }
  | {
      status: "OUT";
      pos: LatLng;
      heading: number;
      home: LatLng;
      arrived: boolean;
      targetKey: string;
    };

async function run() {
  const random = rng(Date.now() % 2 ** 31);
  const agents = new Map<string, Agent>();
  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
  };
  let stopping = false;
  const stop = () => {
    stopping = true;
    if (readSimPid() === process.pid) rmSync(SIM_PID_FILE(), { force: true });
    console.log(`[${new Date().toLocaleTimeString()}] Имитация остановлена.`);
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  console.log(
    `[${new Date().toLocaleTimeString()}] Имитация запущена, сервер ${BASE}.`,
  );

  let lastProblem = "";
  while (!stopping) {
    const started = Date.now();
    try {
      const res = await fetch(`${BASE}/api/positions`, { headers });
      if (!res.ok) throw new Error(`снимок: HTTP ${res.status}`);
      const snap = (await res.json()) as Snapshot;
      const office: LatLng = snap.office ?? { lat: 41.3111, lng: 69.2797 };
      const rooms = snap.zones.filter((z) => z.type !== "OPENSPACE");
      const openspace = snap.zones.find((z) => z.type === "OPENSPACE");
      const positions: unknown[] = [];

      for (const p of snap.people) {
        let a = agents.get(p.id);
        if (p.status === "IN") {
          if (a?.status !== "IN") {
            const desk =
              p.desk ??
              (openspace
                ? randomPointIn(openspace, random)
                : { x: 0.5, y: 0.5 });
            const start =
              p.position?.kind === "INDOOR"
                ? { x: p.position.x, y: p.position.y }
                : desk;
            a = {
              status: "IN",
              indoor: {
                pos: start,
                desk,
                phase: "SITTING",
                target: null,
                wait: Math.floor(random() * 4),
              },
            };
          }
          a = { status: "IN", indoor: indoorTick(a.indoor, rooms, random) };
          positions.push({
            kind: "INDOOR",
            employeeId: p.id,
            x: a.indoor.pos.x,
            y: a.indoor.pos.y,
          });
        } else if (p.status === "OUT") {
          const targetKey = p.target ? `${p.target.lat},${p.target.lng}` : "";
          if (a?.status !== "OUT" || a.targetKey !== targetKey) {
            const start =
              p.position?.kind === "OUTDOOR"
                ? { lat: p.position.lat, lng: p.position.lng }
                : office;
            a = {
              status: "OUT",
              pos: start,
              heading: random() * Math.PI * 2,
              home: start,
              arrived: false,
              targetKey,
            };
          }
          if (p.target && !a.arrived) {
            // Едет к адресу заявки
            const s = geoStepToward(
              a.pos,
              p.target,
              CITY_STEP_M * (0.8 + random() * 0.4),
            );
            a = {
              ...a,
              pos: s.point,
              arrived: s.arrived,
              home: s.arrived ? p.target : a.home,
            };
          } else {
            // На месте — ходит рядом с клиентом; без заявки — гуляет по случайному маршруту
            const w = a.arrived
              ? wanderStep(a.pos, a.heading, 6, a.home, 40, random)
              : wanderStep(
                  a.pos,
                  a.heading,
                  20 + random() * 25,
                  a.home,
                  600,
                  random,
                );
            a = { ...a, pos: w.point, heading: w.heading };
          }
          positions.push({
            kind: "OUTDOOR",
            employeeId: p.id,
            lat: a.pos.lat,
            lng: a.pos.lng,
            accuracy: 12,
          });
        }
        if (a) agents.set(p.id, a);
      }
      for (const id of agents.keys())
        if (!snap.people.some((p) => p.id === id && p.status !== "OFF"))
          agents.delete(id);

      if (positions.length) {
        const r = await fetch(`${BASE}/api/positions`, {
          method: "POST",
          headers,
          body: JSON.stringify({ source: "SIMULATOR", positions }),
        });
        if (!r.ok) throw new Error(`отправка: HTTP ${r.status}`);
        const body = (await r.json()) as {
          accepted: number;
          rejected: unknown[];
        };
        console.log(
          `[${new Date().toLocaleTimeString()}] в офисе: ${snap.people.filter((p) => p.status === "IN").length}, ` +
            `вне офиса: ${snap.people.filter((p) => p.status === "OUT").length}, принято точек: ${body.accepted}` +
            (body.rejected.length
              ? `, отклонено: ${body.rejected.length}`
              : ""),
        );
      } else if (lastProblem !== "idle") {
        console.log(
          `[${new Date().toLocaleTimeString()}] Сейчас никто не отметил приход — ждём.`,
        );
        lastProblem = "idle";
        await sleep(INTERVAL_MS - (Date.now() - started));
        continue;
      }
      lastProblem = "";
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== lastProblem)
        console.log(
          `[${new Date().toLocaleTimeString()}] Сервер недоступен (${msg}), повторим.`,
        );
      lastProblem = msg;
    }
    await sleep(INTERVAL_MS - (Date.now() - started));
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, Math.max(0, ms)));
}

const cmd = process.argv[2] ?? "status";
if (cmd === "on") on();
else if (cmd === "off") off();
else if (cmd === "status") status();
else if (cmd === "run") void run();
else {
  console.log("Команды: pnpm sim on | off | status | run");
  process.exit(1);
}
