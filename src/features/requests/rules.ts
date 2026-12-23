// Правила статусов заявки. Чистые функции — покрыты тестами (rules.test.ts).
import type { RequestStatus } from "@/db/schema";

export type StatusInput = {
  status: RequestStatus;
  assigneeId: string | null;
};

export type StatusResult =
  | { ok: true; status: RequestStatus; closed: boolean }
  | { ok: false; error: "needAssignee" };

/**
 * Приводит статус в порядок с учётом ответственного:
 * - «Новая» + назначен сотрудник → «Назначена»;
 * - «Назначена» без сотрудника → снова «Новая»;
 * - «В работе» и «Выполнена» без сотрудника — ошибка.
 */
export function resolveStatus({
  status,
  assigneeId,
}: StatusInput): StatusResult {
  if (assigneeId) {
    if (status === "NEW")
      return { ok: true, status: "ASSIGNED", closed: false };
    return { ok: true, status, closed: status === "DONE" };
  }
  if (status === "NEW" || status === "ASSIGNED")
    return { ok: true, status: "NEW", closed: false };
  return { ok: false, error: "needAssignee" };
}

/** Срок прошёл, а заявка не выполнена. */
export function isOverdue(
  dueAt: Date | null,
  status: RequestStatus,
  now: Date = new Date(),
): boolean {
  return !!dueAt && status !== "DONE" && dueAt.getTime() < now.getTime();
}

/** Дата из поля <input type="date"> → конец этого дня по Ташкенту (UTC+5). */
export function dueDateToUtc(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return new Date(`${date}T23:59:59+05:00`);
}

/** Обратно: момент в UTC → строка YYYY-MM-DD по Ташкенту. */
export function utcToDueDate(d: Date | null): string {
  if (!d) return "";
  return new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

/** Следующий номер заявки: Z-0001, Z-0002… */
export function nextRequestNumber(last: string | null | undefined): string {
  const n = last ? Number.parseInt(last.replace(/\D/g, ""), 10) || 0 : 0;
  return `Z-${String(n + 1).padStart(4, "0")}`;
}
