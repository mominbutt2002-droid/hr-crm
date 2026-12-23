import { z } from "zod";

// Коды ошибок — это ключи из messages/*.json → errors.*
export const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;

const base = {
  fullName: z.string().trim().min(2, "required").max(80, "tooLong"),
  position: z.string().trim().min(2, "required").max(80, "tooLong"),
  departmentId: z.string().optional().default(""),
  username: z.string().trim().regex(USERNAME_RE, "usernameFormat"),
  deskId: z.string().optional().default(""),
  isActive: z.boolean().default(true),
};

export const createEmployeeSchema = z.object({
  ...base,
  password: z.string().min(8, "passwordShort").max(128, "tooLong"),
});

export const updateEmployeeSchema = z.object({
  ...base,
  password: z
    .string()
    .max(128, "tooLong")
    .refine((v) => v === "" || v.length >= 8, "passwordShort")
    .default(""),
});

export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string; field?: string };
