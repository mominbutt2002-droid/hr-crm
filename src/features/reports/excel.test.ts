import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { computeDay } from "./compute";
import { buildAttendanceWorkbook, type ReportLabels } from "./excel";

const labels: ReportLabels = {
  title: "Отчёт",
  generated: "Сформирован",
  sheetSummary: "Сводка",
  sheetDays: "По дням",
  employee: "Сотрудник",
  daysAtWork: "Дней на работе",
  lates: "Опозданий",
  hoursInOffice: "Часов в офисе",
  hoursOutside: "Часов вне офиса",
  date: "Дата",
  arrival: "Приход",
  departure: "Уход",
  lateMinutes: "Опоздание, мин",
  total: "Итого",
  noCheckout: "не отмечен",
  stillAtWork: "ещё на работе",
};

const at = (hm: string) => new Date(`2026-12-21T${hm}:00+05:00`);

describe("Excel — пример: приход 9:12, обед 13:00–14:00, уход 18:00", async () => {
  const d = computeDay([
    { type: "IN", reason: null, at: at("09:12"), source: "WEB" },
    { type: "OUT", reason: "LUNCH", at: at("13:00"), source: "WEB" },
    { type: "IN", reason: null, at: at("14:00"), source: "WEB" },
    { type: "OUT", reason: "END_OF_DAY", at: at("18:00"), source: "WEB" },
  ]);
  const wb = buildAttendanceWorkbook(
    {
      from: "2026-12-21",
      to: "2026-12-21",
      summary: [
        {
          employee: "Мадина Азизова",
          days: 1,
          lates: 1,
          inOfficeMs: d.inOfficeMs,
          outMs: d.outMs,
        },
      ],
      days: [
        {
          date: "2026-12-21",
          employee: "Мадина Азизова",
          arrival: d.arrival,
          departure: d.departure,
          lateMinutes: 12,
          inOfficeMs: d.inOfficeMs,
          outMs: d.outMs,
          noCheckout: false,
          stillOpen: false,
        },
      ],
    },
    labels,
    "Asia/Tashkent",
  );
  // Записываем и читаем обратно — как настоящий файл
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(await wb.xlsx.writeBuffer());
  // ExcelJS при чтении превращает ячейки с форматом времени в Date (отсчёт Excel — 30.12.1899)
  const minutes = (v: unknown) => {
    const serial =
      v instanceof Date
        ? (v.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000
        : Number(v);
    return Math.round(serial * 1440);
  };

  it("два листа: «Сводка» и «По дням»", () => {
    expect(back.worksheets.map((w) => w.name)).toEqual(["Сводка", "По дням"]);
  });

  it("«По дням»: приход 09:12, уход 18:00, опоздание 12, в офисе 7:48, вне офиса 1:00", () => {
    const ws = back.getWorksheet("По дням");
    const row = ws?.getRow(5);
    expect(row?.getCell(2).value).toBe("Мадина Азизова");
    expect((row?.getCell(1).value as Date).toISOString().slice(0, 10)).toBe(
      "2026-12-21",
    );
    expect(minutes(row?.getCell(3).value)).toBe(9 * 60 + 12);
    expect(minutes(row?.getCell(4).value)).toBe(18 * 60);
    expect(row?.getCell(5).value).toBe(12);
    expect(minutes(row?.getCell(6).value)).toBe(7 * 60 + 48);
    expect(minutes(row?.getCell(7).value)).toBe(60);
    expect(row?.getCell(6).numFmt).toBe("[h]:mm");
  });

  it("«Сводка»: 1 день, 1 опоздание, 7:48 в офисе, 1:00 вне офиса, строка «Итого»", () => {
    const ws = back.getWorksheet("Сводка");
    expect(ws?.getRow(4).values).toEqual([
      undefined,
      "Сотрудник",
      "Дней на работе",
      "Опозданий",
      "Часов в офисе",
      "Часов вне офиса",
    ]);
    const row = ws?.getRow(5);
    expect(row?.getCell(2).value).toBe(1);
    expect(row?.getCell(3).value).toBe(1);
    expect(minutes(row?.getCell(4).value)).toBe(468);
    expect(minutes(row?.getCell(5).value)).toBe(60);
    expect(ws?.getRow(6).getCell(1).value).toBe("Итого");
    expect(
      (ws?.getRow(6).getCell(4).value as { formula: string }).formula,
    ).toBe("SUM(D5:D5)");
  });
});
