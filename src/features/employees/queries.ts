import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

const { employee, user, desk, department } = schema;

export async function listEmployees() {
  return db
    .select({
      id: employee.id,
      fullName: employee.fullName,
      position: employee.position,
      status: employee.status,
      isActive: employee.isActive,
      avatarSeed: employee.avatarSeed,
      username: user.username,
      deskCode: desk.code,
      departmentRu: department.nameRu,
      departmentUz: department.nameUz,
    })
    .from(employee)
    .innerJoin(user, eq(user.id, employee.userId))
    .leftJoin(desk, eq(desk.id, employee.deskId))
    .leftJoin(department, eq(department.id, employee.departmentId))
    .orderBy(asc(employee.fullName));
}

export async function getEmployee(id: string) {
  const [row] = await db
    .select({
      id: employee.id,
      fullName: employee.fullName,
      position: employee.position,
      departmentId: employee.departmentId,
      deskId: employee.deskId,
      isActive: employee.isActive,
      avatarSeed: employee.avatarSeed,
      username: user.username,
    })
    .from(employee)
    .innerJoin(user, eq(user.id, employee.userId))
    .where(eq(employee.id, id));
  return row ?? null;
}

export async function getEmployeeByUserId(userId: string) {
  const [row] = await db
    .select({
      id: employee.id,
      fullName: employee.fullName,
      position: employee.position,
      status: employee.status,
      avatarSeed: employee.avatarSeed,
      deskId: employee.deskId,
      deskCode: desk.code,
      deskPc: desk.pcNumber,
      departmentRu: department.nameRu,
      departmentUz: department.nameUz,
    })
    .from(employee)
    .leftJoin(desk, eq(desk.id, employee.deskId))
    .leftJoin(department, eq(department.id, employee.departmentId))
    .where(eq(employee.userId, userId));
  return row ?? null;
}

/** Справочники для формы: отделы и места (с тем, кто их занимает). */
export async function getFormOptions() {
  const [departments, desks] = await Promise.all([
    db.select().from(department).orderBy(asc(department.nameRu)),
    db
      .select({
        id: desk.id,
        code: desk.code,
        pcNumber: desk.pcNumber,
        occupantId: employee.id,
        occupantName: employee.fullName,
      })
      .from(desk)
      .leftJoin(employee, eq(employee.deskId, desk.id))
      .orderBy(asc(desk.code)),
  ]);
  return { departments, desks };
}

export type FormOptions = Awaited<ReturnType<typeof getFormOptions>>;
