// Файл Excel отчёта по посещаемости: листы «Сводка» и «По дням».
import { TZDate } from "@date-fns/tz";
import ExcelJS from "exceljs";
import { msToExcelDuration } from "./compute";

export type ReportDayRow = {
  date: string; // YYYY-MM-DD
  employee: string;
  arrival: Date | null;
  departure: Date | null;
  lateMinutes: number;
  inOfficeMs: number;
  outMs: number;
  noCheckout: boolean;
  stillOpen: boolean;
};

export type ReportSummaryRow = {
  employee: string;
  days: number;
  lates: number;
  inOfficeMs: number;
  outMs: number;
};

export type ReportData = {
  from: string;
  to: string;
  summary: ReportSummaryRow[];
  days: ReportDayRow[];
};

export type ReportLabels = {
  title: string; // «Отчёт по посещаемости, 01.12.2026 – 31.12.2026»
  generated: string; // «Сформирован: …»
  sheetSummary: string;
  sheetDays: string;
  employee: string;
  daysAtWork: string;
  lates: string;
  hoursInOffice: string;
  hoursOutside: string;
  date: string;
  arrival: string;
  departure: string;
  lateMinutes: string;
  total: string;
  noCheckout: string;
  stillAtWork: string;
};

const HEADER_ROW = 4;
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8E6FB" },
};
const LATE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFDE2E2" },
};
const NOTE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFF6D6" },
};

/** Время дня по часовому поясу офиса → доля суток (Excel-время с форматом hh:mm). */
function localTimeFraction(d: Date, tz: string) {
  const z = new TZDate(d.getTime(), tz);
  return (z.getHours() * 60 + z.getMinutes()) / 1440;
}

/** Дата YYYY-MM-DD → дата Excel (полночь UTC, чтобы не съехала на день). */
function excelDate(key: string) {
  return new Date(`${key}T00:00:00Z`);
}

function setupSheet(
  ws: ExcelJS.Worksheet,
  labels: ReportLabels,
  headers: string[],
  widths: number[],
) {
  ws.getCell("A1").value = labels.title;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A2").value = labels.generated;
  ws.getCell("A2").font = { color: { argb: "FF6B6B80" } };
  const header = ws.getRow(HEADER_ROW);
  header.values = headers;
  header.font = { bold: true };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 32;
  headers.forEach((_, i) => {
    header.getCell(i + 1).fill = HEADER_FILL;
    header.getCell(i + 1).border = {
      bottom: { style: "thin", color: { argb: "FF9B93E8" } },
    };
  });
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  ws.views = [{ state: "frozen", ySplit: HEADER_ROW }];
  ws.autoFilter = {
    from: { row: HEADER_ROW, column: 1 },
    to: { row: HEADER_ROW, column: headers.length },
  };
}

export function buildAttendanceWorkbook(
  data: ReportData,
  labels: ReportLabels,
  tz: string,
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Офис-CRM";
  wb.created = new Date();

  // ─── Лист «Сводка» ───
  const ws1 = wb.addWorksheet(labels.sheetSummary);
  setupSheet(
    ws1,
    labels,
    [
      labels.employee,
      labels.daysAtWork,
      labels.lates,
      labels.hoursInOffice,
      labels.hoursOutside,
    ],
    [32, 16, 16, 18, 18],
  );
  data.summary.forEach((r, i) => {
    const row = ws1.getRow(HEADER_ROW + 1 + i);
    row.values = [
      r.employee,
      r.days,
      r.lates,
      msToExcelDuration(r.inOfficeMs),
      msToExcelDuration(r.outMs),
    ];
    row.getCell(4).numFmt = "[h]:mm";
    row.getCell(5).numFmt = "[h]:mm";
    if (r.lates > 0) row.getCell(3).fill = LATE_FILL;
  });
  // Итого — формулами, чтобы суммы пересчитывались при правке
  if (data.summary.length) {
    const first = HEADER_ROW + 1;
    const last = HEADER_ROW + data.summary.length;
    const total = ws1.getRow(last + 1);
    total.getCell(1).value = labels.total;
    for (const [col, letter, fmt] of [
      [2, "B", undefined],
      [3, "C", undefined],
      [4, "D", "[h]:mm"],
      [5, "E", "[h]:mm"],
    ] as const) {
      const sum = data.summary.reduce(
        (s, r) =>
          s +
          (col === 2
            ? r.days
            : col === 3
              ? r.lates
              : msToExcelDuration(col === 4 ? r.inOfficeMs : r.outMs)),
        0,
      );
      total.getCell(col).value = {
        formula: `SUM(${letter}${first}:${letter}${last})`,
        result: sum,
      };
      if (fmt) total.getCell(col).numFmt = fmt;
    }
    total.font = { bold: true };
    total.border = { top: { style: "thin" } };
  }

  // ─── Лист «По дням» ───
  const ws2 = wb.addWorksheet(labels.sheetDays);
  setupSheet(
    ws2,
    labels,
    [
      labels.date,
      labels.employee,
      labels.arrival,
      labels.departure,
      labels.lateMinutes,
      labels.hoursInOffice,
      labels.hoursOutside,
    ],
    [13, 32, 11, 18, 14, 14, 14],
  );
  data.days.forEach((r, i) => {
    const row = ws2.getRow(HEADER_ROW + 1 + i);
    row.values = [
      excelDate(r.date),
      r.employee,
      r.arrival ? localTimeFraction(r.arrival, tz) : null,
      r.departure
        ? localTimeFraction(r.departure, tz)
        : r.stillOpen
          ? labels.stillAtWork
          : r.noCheckout
            ? labels.noCheckout
            : null,
      r.lateMinutes,
      msToExcelDuration(r.inOfficeMs),
      msToExcelDuration(r.outMs),
    ];
    row.getCell(1).numFmt = "dd.mm.yyyy";
    row.getCell(3).numFmt = "hh:mm";
    row.getCell(4).numFmt = "hh:mm";
    row.getCell(6).numFmt = "[h]:mm";
    row.getCell(7).numFmt = "[h]:mm";
    if (r.lateMinutes > 0) row.getCell(5).fill = LATE_FILL;
    if (!r.departure) row.getCell(4).fill = NOTE_FILL;
  });

  return wb;
}

/** Имя файла: otchet_2026-12-01_2026-12-31.xlsx */
export function reportFileName(from: string, to: string) {
  return `otchet_${from}_${to}.xlsx`;
}
