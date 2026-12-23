"use server";

import { unlink } from "node:fs/promises";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { assertAdmin } from "@/lib/session";
import { generateRandomPlan, pointInRect } from "./geometry";
import { planImagePath } from "./storage";
import { deskMoveSchema, deskSchema, zoneSchema } from "./validation";

export type OfficeResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

const { desk, employee, officeZone, officePlan, auditLog } = schema;

async function guard() {
  try {
    return await assertAdmin();
  } catch {
    return null;
  }
}

function done(id?: string): OfficeResult {
  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, id };
}

/** Название зоны, в которую попало место (для подписей в списках). */
async function zoneNameAt(x: number, y: number) {
  const zones = await db.select().from(officeZone);
  const z = zones
    .filter((r) => pointInRect({ x, y }, r))
    .sort((a, b) => a.w * a.h - b.w * b.h)[0];
  return z ? (z.label ?? z.type) : "";
}

/** Привязать сотрудника к месту: место освобождается от прежнего, у сотрудника — старое место. */
async function bindEmployee(deskId: string, employeeId: string) {
  await db
    .update(employee)
    .set({ deskId: null })
    .where(and(eq(employee.deskId, deskId), ne(employee.id, employeeId)));
  if (employeeId)
    await db
      .update(employee)
      .set({ deskId })
      .where(eq(employee.id, employeeId));
}

export async function saveDesk(
  id: string | null,
  input: unknown,
): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  const parsed = deskSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "generic" };
  const d = parsed.data;

  const [dup] = await db
    .select({ id: desk.id })
    .from(desk)
    .where(eq(desk.code, d.code));
  if (dup && dup.id !== id) return { ok: false, error: "deskCodeTaken" };
  if (d.employeeId) {
    const [e] = await db
      .select({ isActive: employee.isActive })
      .from(employee)
      .where(eq(employee.id, d.employeeId));
    if (!e?.isActive) return { ok: false, error: "badAssignee" };
  }

  const values = {
    code: d.code,
    pcNumber: d.pcNumber || null,
    x: d.x,
    y: d.y,
    zone: await zoneNameAt(d.x, d.y),
  };
  const deskId = id ?? crypto.randomUUID();
  if (id) {
    const [before] = await db.select().from(desk).where(eq(desk.id, id));
    if (!before) return { ok: false, error: "notFound" };
    await db.update(desk).set(values).where(eq(desk.id, id));
  } else {
    await db.insert(desk).values({ id: deskId, ...values });
  }
  if (d.employeeId) await bindEmployee(deskId, d.employeeId);
  else
    await db
      .update(employee)
      .set({ deskId: null })
      .where(eq(employee.deskId, deskId));

  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: id ? "desk.update" : "desk.create",
    entity: "desk",
    entityId: deskId,
    after: { ...values, employeeId: d.employeeId || null },
  });
  return done(deskId);
}

export async function moveDesk(
  id: string,
  input: unknown,
): Promise<OfficeResult> {
  if (!(await guard())) return { ok: false, error: "forbidden" };
  const parsed = deskMoveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const { x, y } = parsed.data;
  await db
    .update(desk)
    .set({ x, y, zone: await zoneNameAt(x, y) })
    .where(eq(desk.id, id));
  return done(id);
}

export async function deleteDesk(id: string): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  // Сотрудник с этого места остаётся без места (внешний ключ: set null)
  await db.delete(desk).where(eq(desk.id, id));
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: "desk.delete",
    entity: "desk",
    entityId: id,
  });
  return done();
}

export async function saveZone(
  id: string | null,
  input: unknown,
): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  const parsed = zoneSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? "generic" };
  const z = parsed.data;
  const values = {
    type: z.type,
    label: z.label || null,
    x: z.x,
    y: z.y,
    w: z.w,
    h: z.h,
  };
  const zoneId = id ?? crypto.randomUUID();
  if (id) await db.update(officeZone).set(values).where(eq(officeZone.id, id));
  else await db.insert(officeZone).values({ id: zoneId, ...values });
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: id ? "zone.update" : "zone.create",
    entity: "office_zone",
    entityId: zoneId,
    after: values,
  });
  return done(zoneId);
}

export async function deleteZone(id: string): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  await db.delete(officeZone).where(eq(officeZone.id, id));
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: "zone.delete",
    entity: "office_zone",
    entityId: id,
  });
  return done();
}

/** Убрать загруженную картинку: план снова рисуется сам. Места и зоны остаются. */
export async function removePlanImage(): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  const [plan] = await db.select().from(officePlan).where(eq(officePlan.id, 1));
  if (plan?.imageFile)
    await unlink(planImagePath(plan.imageFile)).catch(() => {});
  await db
    .insert(officePlan)
    .values({ id: 1, imageFile: null, imageWidth: null, imageHeight: null })
    .onConflictDoUpdate({
      target: officePlan.id,
      set: {
        imageFile: null,
        imageWidth: null,
        imageHeight: null,
        updatedAt: new Date(),
      },
    });
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: "plan.image.remove",
    entity: "office_plan",
    entityId: "1",
  });
  return done();
}

/** Нарисовать план случайным образом: заменяет все места и зоны и убирает картинку. */
export async function generatePlan(): Promise<OfficeResult> {
  const admin = await guard();
  if (!admin) return { ok: false, error: "forbidden" };
  await removePlanImage();
  await replaceWithGeneratedPlan(Math.floor(Math.random() * 2 ** 31));
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: "plan.generate",
    entity: "office_plan",
    entityId: "1",
  });
  return done();
}

/** Общая часть для кнопки и для заполнения базы. Сотрудники остаются без мест. */
async function replaceWithGeneratedPlan(seed: number) {
  const plan = generateRandomPlan(seed);
  await db.transaction(async (tx) => {
    await tx.update(employee).set({ deskId: null });
    await tx.delete(desk);
    await tx.delete(officeZone);
    await tx.insert(officeZone).values(
      plan.zones.map((z) => ({
        type: z.type,
        x: z.x,
        y: z.y,
        w: z.w,
        h: z.h,
      })),
    );
    await tx.insert(desk).values(
      plan.desks.map((d) => ({
        code: d.code,
        pcNumber: d.pcNumber,
        x: d.x,
        y: d.y,
        zone: "OPENSPACE",
      })),
    );
  });
}
