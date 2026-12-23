"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { assertAdmin } from "@/lib/session";
import { clientSchema } from "./validation";

export type ClientActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string; field?: string };

export async function saveClient(
  id: string | null,
  input: unknown,
): Promise<ClientActionResult> {
  let admin: Awaited<ReturnType<typeof assertAdmin>>;
  try {
    admin = await assertAdmin();
  } catch {
    return { ok: false, error: "forbidden" };
  }
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return {
      ok: false,
      error: i?.message ?? "generic",
      field: String(i?.path[0] ?? ""),
    };
  }
  const d = parsed.data;
  const values = {
    name: d.name,
    phone: d.phone,
    address: d.address,
    lat: d.lat,
    lng: d.lng,
    note: d.note || null,
  };

  let clientId = id;
  if (id) {
    const [before] = await db
      .select()
      .from(schema.client)
      .where(eq(schema.client.id, id));
    if (!before) return { ok: false, error: "notFound" };
    await db.update(schema.client).set(values).where(eq(schema.client.id, id));
    await db.insert(schema.auditLog).values({
      actorType: "USER",
      actorId: admin.id,
      action: "client.update",
      entity: "client",
      entityId: id,
      before,
      after: values,
    });
  } else {
    clientId = crypto.randomUUID();
    await db.insert(schema.client).values({ id: clientId, ...values });
    await db.insert(schema.auditLog).values({
      actorType: "USER",
      actorId: admin.id,
      action: "client.create",
      entity: "client",
      entityId: clientId,
      after: values,
    });
  }
  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, id: clientId as string };
}
