import "server-only";
import { and, asc, count, desc, eq, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import type { RequestStatus } from "@/db/schema";

const { request, client, employee } = schema;

export async function listRequests(
  f: { status?: RequestStatus; clientId?: string; assigneeId?: string } = {},
) {
  const where: SQL[] = [];
  if (f.status) where.push(eq(request.status, f.status));
  if (f.clientId) where.push(eq(request.clientId, f.clientId));
  if (f.assigneeId) where.push(eq(request.assigneeId, f.assigneeId));
  return db
    .select({
      id: request.id,
      number: request.number,
      title: request.title,
      status: request.status,
      dueAt: request.dueAt,
      createdAt: request.createdAt,
      clientName: client.name,
      clientAddress: client.address,
      assigneeName: employee.fullName,
      assigneeSeed: employee.avatarSeed,
    })
    .from(request)
    .innerJoin(client, eq(client.id, request.clientId))
    .leftJoin(employee, eq(employee.id, request.assigneeId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(request.number));
}

export type RequestRow = Awaited<ReturnType<typeof listRequests>>[number];

export async function countByStatus() {
  const rows = await db
    .select({ status: request.status, n: count() })
    .from(request)
    .groupBy(request.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<
    Record<RequestStatus, number>
  >;
}

export async function getRequestByNumber(number: string) {
  const [row] = await db
    .select({
      id: request.id,
      number: request.number,
      title: request.title,
      description: request.description,
      status: request.status,
      assigneeId: request.assigneeId,
      dueAt: request.dueAt,
      closedAt: request.closedAt,
      createdAt: request.createdAt,
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      clientAddress: client.address,
      lat: client.lat,
      lng: client.lng,
    })
    .from(request)
    .innerJoin(client, eq(client.id, request.clientId))
    .where(eq(request.number, number));
  return row ?? null;
}

/** Кого можно назначить: только работающие сотрудники. */
export async function assigneeOptions() {
  return db
    .select({
      id: employee.id,
      name: employee.fullName,
      position: employee.position,
    })
    .from(employee)
    .where(eq(employee.isActive, true))
    .orderBy(asc(employee.fullName));
}
