"use server";

import { hashPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { assertAdmin } from "@/lib/session";
import {
  type ActionResult,
  createEmployeeSchema,
  updateEmployeeSchema,
} from "./validation";

const { user, account, employee, session, auditLog } = schema;

function firstIssue(err: {
  issues: { message: string; path: PropertyKey[] }[];
}) {
  const i = err.issues[0];
  return {
    ok: false as const,
    error: i?.message ?? "generic",
    field: String(i?.path[0] ?? ""),
  };
}

async function usernameTaken(username: string, exceptUserId?: string) {
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(
      exceptUserId
        ? and(eq(user.username, username), ne(user.id, exceptUserId))
        : eq(user.username, username),
    );
  return !!row;
}

async function deskTaken(deskId: string, exceptEmployeeId?: string) {
  if (!deskId) return false;
  const [row] = await db
    .select({ id: employee.id })
    .from(employee)
    .where(
      exceptEmployeeId
        ? and(eq(employee.deskId, deskId), ne(employee.id, exceptEmployeeId))
        : eq(employee.deskId, deskId),
    );
  return !!row;
}

export async function createEmployee(input: unknown): Promise<ActionResult> {
  let admin: Awaited<ReturnType<typeof assertAdmin>>;
  try {
    admin = await assertAdmin();
  } catch {
    return { ok: false, error: "forbidden" };
  }
  const parsed = createEmployeeSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const d = parsed.data;
  const login = d.username.toLowerCase();

  if (await usernameTaken(login))
    return { ok: false, error: "usernameTaken", field: "username" };
  if (await deskTaken(d.deskId))
    return { ok: false, error: "deskTaken", field: "deskId" };

  const userId = crypto.randomUUID();
  const employeeId = crypto.randomUUID();
  // Пароль хранится только в виде хеша (scrypt, как в Better Auth)
  const passwordHash = await hashPassword(d.password);

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: d.fullName,
      email: `${login}@example.com`,
      username: login,
      displayUsername: d.username,
      role: "EMPLOYEE",
    });
    await tx.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });
    await tx.insert(employee).values({
      id: employeeId,
      userId,
      fullName: d.fullName,
      position: d.position,
      departmentId: d.departmentId || null,
      deskId: d.deskId || null,
      avatarSeed: login,
      isActive: d.isActive,
    });
    await tx.insert(auditLog).values({
      actorType: "USER",
      actorId: admin.id,
      action: "employee.create",
      entity: "employee",
      entityId: employeeId,
      // Пароль в журнал не пишем
      after: {
        fullName: d.fullName,
        position: d.position,
        username: login,
        deskId: d.deskId || null,
      },
    });
  });

  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, id: employeeId };
}

export async function updateEmployee(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  let admin: Awaited<ReturnType<typeof assertAdmin>>;
  try {
    admin = await assertAdmin();
  } catch {
    return { ok: false, error: "forbidden" };
  }
  const parsed = updateEmployeeSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const d = parsed.data;
  const login = d.username.toLowerCase();

  const [current] = await db.select().from(employee).where(eq(employee.id, id));
  if (!current) return { ok: false, error: "notFound" };

  if (await usernameTaken(login, current.userId))
    return { ok: false, error: "usernameTaken", field: "username" };
  if (await deskTaken(d.deskId, id))
    return { ok: false, error: "deskTaken", field: "deskId" };

  const passwordHash = d.password ? await hashPassword(d.password) : null;

  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        name: d.fullName,
        username: login,
        displayUsername: d.username,
        email: `${login}@example.com`,
      })
      .where(eq(user.id, current.userId));
    await tx
      .update(employee)
      .set({
        fullName: d.fullName,
        position: d.position,
        departmentId: d.departmentId || null,
        deskId: d.deskId || null,
        isActive: d.isActive,
      })
      .where(eq(employee.id, id));
    if (passwordHash) {
      await tx
        .update(account)
        .set({ password: passwordHash })
        .where(
          and(
            eq(account.userId, current.userId),
            eq(account.providerId, "credential"),
          ),
        );
    }
    // Новый пароль или увольнение — завершаем все сессии сотрудника
    if (passwordHash || !d.isActive) {
      await tx.delete(session).where(eq(session.userId, current.userId));
    }
    await tx.insert(auditLog).values({
      actorType: "USER",
      actorId: admin.id,
      action: "employee.update",
      entity: "employee",
      entityId: id,
      before: {
        fullName: current.fullName,
        position: current.position,
        deskId: current.deskId,
        isActive: current.isActive,
      },
      after: {
        fullName: d.fullName,
        position: d.position,
        username: login,
        deskId: d.deskId || null,
        isActive: d.isActive,
        passwordChanged: !!passwordHash,
      },
    });
  });

  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, id };
}
