import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { GENERATED_ASPECT } from "./geometry";

const { desk, employee, officeZone, officePlan } = schema;

export async function getOfficePlan() {
  const [plan] = await db.select().from(officePlan).where(eq(officePlan.id, 1));
  const [desks, zones, employees] = await Promise.all([
    db
      .select({
        id: desk.id,
        code: desk.code,
        pcNumber: desk.pcNumber,
        x: desk.x,
        y: desk.y,
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeStatus: employee.status,
        avatarSeed: employee.avatarSeed,
      })
      .from(desk)
      .leftJoin(employee, eq(employee.deskId, desk.id))
      .orderBy(asc(desk.code)),
    db.select().from(officeZone).orderBy(asc(officeZone.createdAt)),
    db
      .select({
        id: employee.id,
        name: employee.fullName,
        position: employee.position,
        deskId: employee.deskId,
      })
      .from(employee)
      .where(eq(employee.isActive, true))
      .orderBy(asc(employee.fullName)),
  ]);
  const hasImage = !!plan?.imageFile && !!plan.imageWidth && !!plan.imageHeight;
  return {
    image: hasImage
      ? {
          // Метка времени в адресе — чтобы браузер не показывал старую картинку из кеша
          src: `/api/office-plan/image?v=${plan.updatedAt.getTime()}`,
          width: plan.imageWidth as number,
          height: plan.imageHeight as number,
        }
      : null,
    aspect: hasImage
      ? { w: plan.imageWidth as number, h: plan.imageHeight as number }
      : GENERATED_ASPECT,
    desks,
    zones: zones.map((z) => ({
      id: z.id,
      type: z.type,
      label: z.label,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    })),
    employees,
  };
}

export type OfficePlanData = Awaited<ReturnType<typeof getOfficePlan>>;
export type PlanDesk = OfficePlanData["desks"][number];
export type PlanZone = OfficePlanData["zones"][number];

/**
 * План для сотрудника: зоны и точки мест без имён и статусов коллег —
 * сотрудник видит только своё место.
 */
export async function getMyDeskPlan(deskId: string | null) {
  const [plan] = await db.select().from(officePlan).where(eq(officePlan.id, 1));
  const [desks, zones] = await Promise.all([
    db
      .select({
        id: desk.id,
        code: desk.code,
        pcNumber: desk.pcNumber,
        x: desk.x,
        y: desk.y,
      })
      .from(desk),
    db.select().from(officeZone).orderBy(asc(officeZone.createdAt)),
  ]);
  const hasImage = !!plan?.imageFile && !!plan.imageWidth && !!plan.imageHeight;
  return {
    image: hasImage
      ? { src: `/api/office-plan/image?v=${plan.updatedAt.getTime()}` }
      : null,
    aspect: hasImage
      ? { w: plan.imageWidth as number, h: plan.imageHeight as number }
      : GENERATED_ASPECT,
    zones: zones.map((z) => ({
      id: z.id,
      type: z.type,
      label: z.label,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    })),
    desks: desks.map((d) => ({
      id: d.id,
      x: d.x,
      y: d.y,
      mine: d.id === deskId,
    })),
    mine: desks.find((d) => d.id === deskId) ?? null,
  };
}

export type MyDeskPlan = Awaited<ReturnType<typeof getMyDeskPlan>>;
