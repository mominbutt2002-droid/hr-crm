import { z } from "zod";

// Коды ошибок — ключи messages/*.json → errors.*
export const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;

export const clientSchema = z.object({
  name: z.string().trim().min(2, "required").max(120, "tooLong"),
  phone: z.string().trim().regex(PHONE_RE, "phoneFormat"),
  address: z.string().trim().min(3, "required").max(200, "tooLong"),
  lat: z.number({ error: "pointRequired" }).min(-90).max(90),
  lng: z.number({ error: "pointRequired" }).min(-180).max(180),
  note: z.string().trim().max(500, "tooLong").optional().default(""),
});

export type ClientInput = z.input<typeof clientSchema>;
