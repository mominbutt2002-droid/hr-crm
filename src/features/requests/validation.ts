import { z } from "zod";
import { REQUEST_STATUSES } from "@/db/schema";

const dueDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "dateFormat")
  .optional()
  .default("");

export const createRequestSchema = z.object({
  clientId: z.string().min(1, "chooseClient"),
  title: z.string().trim().min(3, "required").max(120, "tooLong"),
  description: z.string().trim().min(3, "required").max(2000, "tooLong"),
  assigneeId: z.string().optional().default(""),
  dueDate,
});

export const updateRequestSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  assigneeId: z.string().optional().default(""),
  dueDate,
});

export type CreateRequestInput = z.input<typeof createRequestSchema>;
export type UpdateRequestInput = z.input<typeof updateRequestSchema>;
