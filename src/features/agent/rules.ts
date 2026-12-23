// Правила для ИИ-агента (MCP). Чистые функции — покрыты тестами (rules.test.ts).
import type { RequestStatus, Status } from "@/db/schema";

const CYR: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "j",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "x",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ў: "o",
  қ: "q",
  ғ: "g",
  ҳ: "h",
};

/**
 * Ключ для сравнения имён: без регистра, кириллица → латиница,
 * «kh» = «x», «zh» = «j», без апострофов (Oʻ, G‘). Так «Ахмедова», «Axmedova»
 * и «Akhmedova» дают один и тот же ключ.
 */
export function nameKey(s: string): string {
  return [...s.toLowerCase()]
    .map((ch) => CYR[ch] ?? ch)
    .join("")
    .replace(/['‘’ʻʼ`]/g, "")
    .replace(/kh/g, "x")
    .replace(/zh/g, "j")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Подходит ли имя под запрос: каждое слово запроса — часть имени. */
export function matchesName(fullName: string, query: string): boolean {
  const words = nameKey(query).split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const key = nameKey(fullName);
  return words.every((w) => key.includes(w));
}

/** Поиск по имени. Если есть точное совпадение ФИО — только оно. */
export function findByName<T extends { name: string }>(
  people: T[],
  query: string,
): T[] {
  const found = people.filter((p) => matchesName(p.name, query));
  const exact = found.filter((p) => nameKey(p.name) === nameKey(query));
  return exact.length > 0 ? exact : found;
}

/** «Z-0007», «z7», «7», «№ 7», «З-7» → «Z-0007». */
export function parseRequestNumber(input: string): string | null {
  const m = /^\s*(?:№\s*)?(?:[zZзЗ]\s*-?\s*)?0*(\d{1,6})\s*$/.exec(input);
  if (!m) return null;
  return `Z-${m[1].padStart(4, "0")}`;
}

export type Candidate = {
  id: string;
  name: string;
  status: Status;
  /** Рабочий день сегодня открыт (отметил приход и не закончил день). */
  hasOpenDay: boolean;
  /** Заявки «назначена» и «в работе». */
  activeRequests: number;
  statusSince: Date | null;
};

export type PickResult =
  | { ok: true; employee: Candidate }
  | { ok: false; error: "noFreeEmployee" }
  | { ok: false; error: "notInOffice"; employee: Candidate }
  | { ok: false; error: "busy"; employee: Candidate };

/** Свободный сотрудник в офисе: статус «В офисе», день открыт, нет активных заявок. */
export function isFree(c: Candidate): boolean {
  return c.status === "IN" && c.hasOpenDay && c.activeRequests === 0;
}

/**
 * Кого назначить. Если сотрудник указан — проверяем, что он в офисе и свободен.
 * Иначе берём того, кто дольше всех находится в офисе без задачи.
 */
export function pickFreeEmployee(
  candidates: Candidate[],
  preferredId?: string,
): PickResult {
  if (preferredId) {
    const c = candidates.find((x) => x.id === preferredId);
    if (!c) return { ok: false, error: "noFreeEmployee" };
    if (c.status !== "IN" || !c.hasOpenDay)
      return { ok: false, error: "notInOffice", employee: c };
    if (c.activeRequests > 0) return { ok: false, error: "busy", employee: c };
    return { ok: true, employee: c };
  }
  const free = candidates.filter(isFree).sort((a, b) => {
    const ta = a.statusSince?.getTime() ?? 0;
    const tb = b.statusSince?.getTime() ?? 0;
    return ta - tb || a.name.localeCompare(b.name, "ru");
  });
  return free[0]
    ? { ok: true, employee: free[0] }
    : { ok: false, error: "noFreeEmployee" };
}

export type AssignPlan =
  | { ok: true; status: RequestStatus }
  | { ok: false; error: "requestDone" | "alreadyAssigned" };

/** Можно ли назначить заявку: выполненную — нельзя, чужую — только с reassign. */
export function planAssign(
  req: { status: RequestStatus; assigneeId: string | null },
  reassign = false,
): AssignPlan {
  if (req.status === "DONE") return { ok: false, error: "requestDone" };
  if (req.assigneeId && !reassign)
    return { ok: false, error: "alreadyAssigned" };
  // Новый ответственный ещё не начал работу
  return { ok: true, status: "ASSIGNED" };
}
