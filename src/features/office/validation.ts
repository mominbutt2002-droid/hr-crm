import { z } from "zod";
import { ZONE_TYPES } from "@/db/schema";

const frac = z.number().min(0).max(1);

export const deskSchema = z.object({
  code: z.string().trim().min(1, "required").max(10, "tooLong"),
  pcNumber: z.string().trim().max(20, "tooLong").optional().default(""),
  employeeId: z.string().optional().default(""),
  x: frac,
  y: frac,
});

export const deskMoveSchema = z.object({ x: frac, y: frac });

export const zoneSchema = z
  .object({
    type: z.enum(ZONE_TYPES),
    label: z.string().trim().max(40, "tooLong").optional().default(""),
    x: frac,
    y: frac,
    w: z.number().min(0.03).max(1),
    h: z.number().min(0.03).max(1),
  })
  .refine((r) => r.x + r.w <= 1.0001 && r.y + r.h <= 1.0001, "zoneOutside");

export type DeskInput = z.input<typeof deskSchema>;
export type ZoneInput = z.input<typeof zoneSchema>;
