import { isDeviceRequest } from "@/features/positions/device-auth";
import { positionBatchSchema } from "@/features/positions/schema";
import {
  employeeIdForUser,
  getLiveSnapshot,
  ingestPositions,
} from "@/features/positions/service";
import { getCurrentUser } from "@/lib/session";

/**
 * POST — принять точки. Кто может:
 *  - устройство с ключом POSITIONS_TOKEN (имитация, датчики) — за любого сотрудника;
 *  - сотрудник, вошедший на сайт (телефон), — только своё положение, источник PHONE.
 */
export async function POST(req: Request) {
  const device = isDeviceRequest(req);
  const user = device ? null : await getCurrentUser();
  if (!device && !user)
    return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = positionBatchSchema.safeParse(body);
  if (!parsed.success)
    return Response.json({ error: "badRequest" }, { status: 400 });

  if (device) {
    if (parsed.data.source === "PHONE")
      return Response.json({ error: "badSource" }, { status: 400 });
    return Response.json(
      await ingestPositions(parsed.data.source, parsed.data.positions),
    );
  }
  // Телефон сотрудника: только своё положение. У админа нет карточки сотрудника.
  const own = user ? await employeeIdForUser(user.id) : null;
  if (!own) return Response.json({ error: "forbidden" }, { status: 403 });
  return Response.json(
    await ingestPositions("PHONE", parsed.data.positions, {
      onlyEmployeeId: own,
    }),
  );
}

/** GET — снимок «кто где сейчас»: только админ или устройство с ключом. */
export async function GET(req: Request) {
  if (!isDeviceRequest(req)) {
    const user = await getCurrentUser();
    if (user?.role !== "ADMIN")
      return Response.json({ error: "forbidden" }, { status: 403 });
  }
  return Response.json(await getLiveSnapshot(), {
    headers: { "Cache-Control": "no-store" },
  });
}
