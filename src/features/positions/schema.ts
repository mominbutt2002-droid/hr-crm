// Формат сообщений о положении — один для имитации, телефона и будущих датчиков.
import { z } from "zod";
import { POSITION_SOURCES } from "@/db/schema";

const frac = z.number().min(0).max(1);

/** Точка на плане офиса (доли от ширины и высоты плана). */
const indoor = z.object({
  kind: z.literal("INDOOR"),
  employeeId: z.string().min(1).max(64),
  x: frac,
  y: frac,
  at: z.coerce.date().optional(),
});

/** Точка в городе (широта и долгота). */
const outdoor = z.object({
  kind: z.literal("OUTDOOR"),
  employeeId: z.string().min(1).max(64),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).optional(),
  at: z.coerce.date().optional(),
});

export const positionReportSchema = z.discriminatedUnion("kind", [
  indoor,
  outdoor,
]);

/** Тело запроса POST /api/positions: пачка точек до 200 штук. */
export const positionBatchSchema = z.object({
  source: z.enum(POSITION_SOURCES),
  positions: z.array(positionReportSchema).min(1).max(200),
});

export type PositionReport = z.infer<typeof positionReportSchema>;
export type PositionBatch = z.infer<typeof positionBatchSchema>;
