// Запуск и остановка имитации движения (scripts/sim.ts).
// Общий код для команды `pnpm sim on|off` и для кнопки у админа на странице «Где сотрудники».
// Без "server-only": модуль подключает и обычный Node-скрипт.
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const dataDir = () => path.join(process.cwd(), "data");
export const SIM_PID_FILE = () => path.join(dataDir(), "sim.pid");
export const SIM_LOG_FILE = () => path.join(dataDir(), "sim.log");

export function readSimPid(): number | null {
  const file = SIM_PID_FILE();
  if (!existsSync(file)) return null;
  const pid = Number(readFileSync(file, "utf8").trim());
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

function isAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Номер процесса имитации, если она сейчас работает. */
export function simRunningPid(): number | null {
  const pid = readSimPid();
  return pid && isAlive(pid) ? pid : null;
}

export type SimStartResult =
  | { ok: true; pid: number; already: boolean }
  | { ok: false; error: "noToken" | "spawnFailed" };

/** Включить имитацию в фоне. Если уже работает — ничего не делает. */
export function startSim(): SimStartResult {
  const running = simRunningPid();
  if (running) return { ok: true, pid: running, already: true };
  if ((process.env.POSITIONS_TOKEN ?? "").length < 16)
    return { ok: false, error: "noToken" };
  mkdirSync(dataDir(), { recursive: true });
  const log = openSync(SIM_LOG_FILE(), "a");
  const child = spawn(
    process.execPath,
    [
      "--env-file-if-exists=.env.local",
      "--import",
      "tsx",
      "scripts/sim.ts",
      "run",
    ],
    {
      detached: true,
      stdio: ["ignore", log, log],
      windowsHide: true,
      cwd: process.cwd(),
    },
  );
  if (!child.pid) return { ok: false, error: "spawnFailed" };
  child.unref();
  writeFileSync(SIM_PID_FILE(), String(child.pid));
  return { ok: true, pid: child.pid, already: false };
}

/** Выключить имитацию. Возвращает false, если она и так не работала. */
export function stopSim(): boolean {
  const pid = simRunningPid();
  rmSync(SIM_PID_FILE(), { force: true });
  if (!pid) return false;
  process.kill(pid);
  return true;
}
