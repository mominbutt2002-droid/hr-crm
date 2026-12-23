import { buildPresence } from "@/features/office/presence";
import { getLiveSnapshot } from "@/features/positions/service";
import { getCurrentUser } from "@/lib/session";

/**
 * Кто сейчас в офисе и где на плане — для мини-карты на главной админа.
 * Мини-карта спрашивает каждые 3 секунды. Только админ: сотрудник не видит коллег.
 * Отдаём только тех, кто в офисе: координаты в городе сюда не попадают.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (user.role !== "ADMIN")
    return Response.json({ error: "forbidden" }, { status: 403 });
  const presence = buildPresence(await getLiveSnapshot());
  return Response.json(presence, { headers: { "Cache-Control": "no-store" } });
}
