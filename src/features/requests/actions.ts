"use server";

import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { assertAdmin } from "@/lib/session";
import { dueDateToUtc, nextRequestNumber, resolveStatus } from "./rules";
import { createRequestSchema, updateRequestSchema } from "./validation";

export type RequestActionResult =
  | { ok: true; number: string }
  | { ok: false; error: string; field?: string };

const { request, client, employee, auditLog } = schema;

async function activeEmployeeExists(id: string) {
  const [e] = await db
    .select({ isActive: employee.isActive })
    .from(employee)
    .where(eq(employee.id, id));
  return !!e?.isActive;
}

function issue(err: { issues: { message: string; path: PropertyKey[] }[] }) {
  const i = err.issues[0];
  return {
    ok: false as const,
    error: i?.message ?? "generic",
    field: String(i?.path[0] ?? ""),
  };
}

export async function createRequest(
  input: unknown,
): Promise<RequestActionResult> {
  let admin: Awaited<ReturnType<typeof assertAdmin>>;
  try {
    admin = await assertAdmin();
  } catch {
    return { ok: false, error: "forbidden" };
  }
  const parsed = createRequestSchema.safeParse(input);
  if (!parsed.success) return issue(parsed.error);
  const d = parsed.data;

  const [c] = await db.select().from(client).where(eq(client.id, d.clientId));
  if (!c) return { ok: false, error: "chooseClient", field: "clientId" };
  if (d.assigneeId && !(await activeEmployeeExists(d.assigneeId)))
    return { ok: false, error: "badAssignee", field: "assigneeId" };

  const st = resolveStatus({ status: "NEW", assigneeId: d.assigneeId || null });
  if (!st.ok) return { ok: false, error: st.error };

  const number = await db.transaction(async (tx) => {
    const [last] = await tx
      .select({ number: request.number })
      .from(request)
      .orderBy(desc(request.number))
      .limit(1);
    const num = nextRequestNumber(last?.number);
    const id = crypto.randomUUID();
    const values = {
      id,
      number: num,
      clientId: c.id,
      title: d.title,
      description: d.description,
      status: st.status,
      assigneeId: d.assigneeId || null,
      // Адрес и точка по умолчанию — как у клиента
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      dueAt: dueDateToUtc(d.dueDate),
    };
    await tx.insert(request).values(values);
    await tx.insert(auditLog).values({
      actorType: "USER",
      actorId: admin.id,
      action: "request.create",
      entity: "request",
      entityId: id,
      after: values,
    });
    return num;
  });

  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, number };
}

/** Смена статуса, назначение сотрудника и срока. */
export async function updateRequest(
  number: string,
  input: unknown,
): Promise<RequestActionResult> {
  let admin: Awaited<ReturnType<typeof assertAdmin>>;
  try {
    admin = await assertAdmin();
  } catch {
    return { ok: false, error: "forbidden" };
  }
  const parsed = updateRequestSchema.safeParse(input);
  if (!parsed.success) return issue(parsed.error);
  const d = parsed.data;

  const [before] = await db
    .select()
    .from(request)
    .where(eq(request.number, number));
  if (!before) return { ok: false, error: "notFound" };
  if (
    d.assigneeId &&
    d.assigneeId !== before.assigneeId &&
    !(await activeEmployeeExists(d.assigneeId))
  )
    return { ok: false, error: "badAssignee", field: "assigneeId" };

  const st = resolveStatus({
    status: d.status,
    assigneeId: d.assigneeId || null,
  });
  if (!st.ok) return { ok: false, error: st.error, field: "assigneeId" };

  const after = {
    status: st.status,
    assigneeId: d.assigneeId || null,
    dueAt: dueDateToUtc(d.dueDate),
    closedAt: st.closed ? (before.closedAt ?? new Date()) : null,
  };
  await db.update(request).set(after).where(eq(request.id, before.id));
  await db.insert(auditLog).values({
    actorType: "USER",
    actorId: admin.id,
    action: "request.update",
    entity: "request",
    entityId: before.id,
    before: {
      status: before.status,
      assigneeId: before.assigneeId,
      dueAt: before.dueAt,
    },
    after,
  });

  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, number };
}
