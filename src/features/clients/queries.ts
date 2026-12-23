import "server-only";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";

const { client, request } = schema;

export async function listClients() {
  return db
    .select({
      id: client.id,
      name: client.name,
      phone: client.phone,
      address: client.address,
      lat: client.lat,
      lng: client.lng,
      openRequests: count(request.id),
    })
    .from(client)
    .leftJoin(
      request,
      and(eq(request.clientId, client.id), ne(request.status, "DONE")),
    )
    .groupBy(client.id)
    .orderBy(asc(client.name));
}

export async function getClient(id: string) {
  const [row] = await db.select().from(client).where(eq(client.id, id));
  return row ?? null;
}

export async function clientOptions() {
  return db
    .select({ id: client.id, name: client.name, address: client.address })
    .from(client)
    .orderBy(asc(client.name));
}
