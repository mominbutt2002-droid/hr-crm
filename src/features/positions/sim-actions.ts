"use server";

import { db, schema } from "@/db";
import { assertAdmin } from "@/lib/session";
import { simRunningPid, startSim, stopSim } from "@/lib/sim-control";

export type SimResult =
  | { ok: true; running: boolean }
  | { ok: false; error: string };

async function guard() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

/** Включить или выключить имитацию движения. Только админ. */
export async function setSimulation(on: boolean): Promise<SimResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  if (on) {
    const r = startSim();
    if (!r.ok)
      return {
        ok: false,
        error: r.error === "noToken" ? "simNoToken" : "simFailed",
      };
  } else {
    stopSim();
  }
  await db.insert(schema.auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: on ? "simulation.on" : "simulation.off",
    entity: "simulation",
    entityId: "sim",
  });
  return { ok: true, running: simRunningPid() !== null };
}

/** Работает ли имитация сейчас (её могли включить и командой pnpm sim on). */
export async function getSimulationStatus(): Promise<SimResult> {
  if (!(await guard())) return { ok: false, error: "forbidden" };
  return { ok: true, running: simRunningPid() !== null };
}
