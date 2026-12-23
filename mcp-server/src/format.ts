// Ответы CRM → понятный текст для агента (на языке MCP_LOCALE).
import { has, t } from "./i18n";

const dash = () => t("mcp.out.dash");
const date = (d: string) => d.split("-").reverse().join(".");
const hm = (minutes: number) =>
  t("mcp.out.hm", { h: Math.floor(minutes / 60), m: minutes % 60 });
const label = (key: string) => (has(key) ? t(key) : key);

type Status = "IN" | "OUT" | "OFF";

export type WhereData = {
  at: string;
  date: string;
  people: {
    name: string;
    position: string;
    department: string | null;
    status: Status;
    since: string | null;
    outReason: string | null;
    desk: string | null;
    request: { number: string; client: string } | null;
    place:
      | {
          kind: "OFFICE";
          zone: { type: string; label: string | null } | null;
          updatedAt: string;
        }
      | { kind: "CITY"; lat: number; lng: number; updatedAt: string }
      | null;
  }[];
};

export function formatWhere(d: WhereData): string {
  const n = (s: Status) => d.people.filter((p) => p.status === s).length;
  const lines = [
    t("mcp.out.whereTitle", { date: date(d.date), time: d.at }),
    t("mcp.out.whereCounts", { in: n("IN"), out: n("OUT"), off: n("OFF") }),
    "",
  ];
  const order: Status[] = ["IN", "OUT", "OFF"];
  for (const p of [...d.people].sort(
    (a, b) => order.indexOf(a.status) - order.indexOf(b.status),
  )) {
    let line = `• ${p.name} (${p.position}) — ${t(`status.${p.status}`)}`;
    if (p.status !== "OFF" && p.since)
      line += ` ${t("mcp.out.since", { time: p.since })}`;
    if (p.outReason) line += ` (${label(`mcp.reason.${p.outReason}`)})`;
    const parts: string[] = [];
    if (p.status === "IN") {
      if (p.place?.kind === "OFFICE" && p.place.zone)
        parts.push(
          t("mcp.out.zone", {
            zone: p.place.zone.label || label(`zoneType.${p.place.zone.type}`),
          }),
        );
      if (p.desk) parts.push(t("mcp.out.desk", { code: p.desk }));
    }
    if (p.status === "OUT") {
      if (p.request) parts.push(t("mcp.out.request", p.request));
      parts.push(
        p.place?.kind === "CITY"
          ? t("mcp.out.city", {
              lat: p.place.lat,
              lng: p.place.lng,
              time: p.place.updatedAt,
            })
          : t("mcp.out.noPosition"),
      );
    }
    if (parts.length) line += `; ${parts.join("; ")}`;
    lines.push(line);
  }
  return lines.join("\n");
}

export type FindData = {
  people: {
    name: string;
    position: string;
    department: string | null;
    isActive: boolean;
    status: Status;
    since: string | null;
    outReason: string | null;
    desk: string | null;
    today: {
      arrival: string | null;
      departure: string | null;
      lateMinutes: number;
    } | null;
    activeRequests: {
      number: string;
      title: string;
      status: string;
      client: string;
    }[];
  }[];
};

export function formatFind(d: FindData): string {
  const lines = [t("mcp.out.findTitle", { count: d.people.length })];
  for (const p of d.people) {
    lines.push("");
    const head = [p.name, p.position, p.department].filter(Boolean).join(", ");
    lines.push(`• ${head}`);
    if (!p.isActive) {
      lines.push(`  ${t("mcp.out.inactive")}`);
      continue;
    }
    let st = `  ${t(`status.${p.status}`)}`;
    if (p.status !== "OFF" && p.since)
      st += ` ${t("mcp.out.since", { time: p.since })}`;
    if (p.outReason) st += ` (${label(`mcp.reason.${p.outReason}`)})`;
    if (p.desk) st += `; ${t("mcp.out.desk", { code: p.desk })}`;
    lines.push(st);
    lines.push(
      `  ${
        p.today
          ? p.today.departure
            ? t("mcp.out.today", {
                arrival: p.today.arrival ?? dash(),
                departure: p.today.departure,
                late: p.today.lateMinutes,
              })
            : t("mcp.out.todayOpen", {
                arrival: p.today.arrival ?? dash(),
                late: p.today.lateMinutes,
              })
          : t("mcp.out.notToday")
      }`,
    );
    lines.push(
      `  ${
        p.activeRequests.length
          ? t("mcp.out.activeRequests", {
              list: p.activeRequests
                .map(
                  (r) =>
                    `${r.number} «${r.title}» (${r.client}, ${label(`reqStatus.${r.status}`)})`,
                )
                .join("; "),
            })
          : t("mcp.out.noActiveRequests")
      }`,
    );
  }
  return lines.join("\n");
}

export type LateData = {
  date: string;
  workingDay: boolean;
  workdayStart: string;
  lateAfter: string | null;
  checkedIn: number;
  total: number;
  late: { name: string; arrival: string | null; lateMinutes: number }[];
  notCheckedIn: string[];
};

export function formatLate(d: LateData): string {
  const lines: string[] = [];
  if (!d.workingDay)
    lines.push(t("mcp.out.notWorkingDay", { date: date(d.date) }));
  else
    lines.push(
      t("mcp.out.lateTitle", {
        date: date(d.date),
        start: d.workdayStart,
        deadline: d.lateAfter ?? dash(),
      }),
    );
  if (d.workingDay) {
    if (d.late.length === 0) lines.push(t("mcp.out.noLate"));
    for (const r of d.late)
      lines.push(
        `• ${t("mcp.out.lateRow", { name: r.name, arrival: r.arrival ?? dash(), minutes: r.lateMinutes })}`,
      );
  }
  lines.push(
    t("mcp.out.checkedIn", { checkedIn: d.checkedIn, total: d.total }),
  );
  if (d.notCheckedIn.length)
    lines.push(t("mcp.out.notCheckedIn", { names: d.notCheckedIn.join(", ") }));
  return lines.join("\n");
}

export type SummaryData = {
  from: string;
  to: string;
  summary: {
    name: string;
    daysAtWork: number;
    lates: number;
    inOfficeMinutes: number;
    outsideMinutes: number;
  }[];
  days: {
    date: string;
    name: string;
    arrival: string | null;
    departure: string | null;
    departureNote: "STILL_AT_WORK" | "NO_CHECKOUT" | null;
    lateMinutes: number;
    inOfficeMinutes: number;
    outsideMinutes: number;
  }[];
  daysTotal: number;
  daysShown: number;
};

export function formatSummary(d: SummaryData): string {
  const lines = [
    t("mcp.out.summaryTitle", { from: date(d.from), to: date(d.to) }),
    "",
    t("mcp.out.summaryHeader"),
  ];
  for (const s of d.summary)
    lines.push(
      `• ${t("mcp.out.summaryRow", {
        name: s.name,
        days: s.daysAtWork,
        lates: s.lates,
        office: hm(s.inOfficeMinutes),
        outside: hm(s.outsideMinutes),
      })}`,
    );
  lines.push("", t("mcp.out.daysHeader"));
  if (d.days.length === 0) lines.push(t("mcp.out.noDays"));
  for (const r of d.days)
    lines.push(
      `• ${t("mcp.out.dayRow", {
        date: date(r.date),
        name: r.name,
        arrival: r.arrival ?? dash(),
        departure:
          r.departure ??
          (r.departureNote === "STILL_AT_WORK"
            ? t("mcp.out.stillAtWork")
            : r.departureNote === "NO_CHECKOUT"
              ? t("mcp.out.noCheckout")
              : dash()),
        late: r.lateMinutes,
        office: hm(r.inOfficeMinutes),
        outside: hm(r.outsideMinutes),
      })}`,
    );
  if (d.daysShown < d.daysTotal)
    lines.push(
      "",
      t("mcp.out.daysCut", { shown: d.daysShown, total: d.daysTotal }),
    );
  return lines.join("\n");
}

export type AssignData = {
  number: string;
  title: string;
  client: string;
  status: string;
  assignee: { name: string; desk: string | null };
  previousAssignee: string | null;
};

export function formatAssign(d: AssignData): string {
  const lines = [
    t("mcp.out.assigned", {
      number: d.number,
      title: d.title,
      client: d.client,
      name: d.assignee.name,
      desk: d.assignee.desk
        ? t("mcp.out.assignedDesk", { code: d.assignee.desk })
        : "",
      status: label(`reqStatus.${d.status}`),
    }),
  ];
  if (d.previousAssignee)
    lines.push(t("mcp.out.previous", { name: d.previousAssignee }));
  return lines.join("\n");
}
