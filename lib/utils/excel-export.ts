import type { Workbook, Worksheet, Borders, Fill, Font } from "exceljs";
import type { AttendanceDailySheet } from "../attendance-export";
import { ATTENDANCE_DROPDOWN_VALUES } from "../attendance-export";
import type { ExportEmployee } from "../export-confirmation";
import type { ExportColumn } from "./export";

const BORDER_COLOR = "FFD1D5DB";

const THIN_BORDER: Partial<Borders> = {
  top: { style: "thin", color: { argb: BORDER_COLOR } },
  left: { style: "thin", color: { argb: BORDER_COLOR } },
  bottom: { style: "thin", color: { argb: BORDER_COLOR } },
  right: { style: "thin", color: { argb: BORDER_COLOR } },
};

function solidFill(argb: string): Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

function makeFont(argb: string, bold = false): Partial<Font> {
  return { color: { argb }, bold, name: "Calibri", size: 11 };
}

/** 1-based Excel column index to column letter(s): 1 -> A, 27 -> AA. */
export function excelColumnLetter(columnIndex: number): string {
  let n = columnIndex;
  let result = "";
  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

const ATTENDANCE_STYLES: Record<string, { fill: string; font: string }> = {
  Early: { fill: "FF388E3C", font: "FF000000" },
  "Late (Permitted)": { fill: "FFFFB300", font: "FF000000" },
  Late: { fill: "FFC00000", font: "FFFFFFFF" },
  Absent: { fill: "FF3A3A3A", font: "FFFFFFFF" },
  "Paid Leave": { fill: "FFE066FF", font: "FF000000" },
  "Unpaid Leave": { fill: "FFF3E5F5", font: "FF000000" },
  "Work From Home": { fill: "FFE3F2FD", font: "FF0D47A1" },
  "Public Holiday": { fill: "FFFFF8E1", font: "FF5D4037" },
  Suspension: { fill: "FFFFFFFF", font: "FF000000" },
  CDS: { fill: "FFFFFFFF", font: "FF000000" },
  "Not Joined": { fill: "FFFFFFFF", font: "FF000000" },
  Resigned: { fill: "FFFFFFFF", font: "FF000000" },
  "Contract Ended": { fill: "FFFFFFFF", font: "FF000000" },
};

const TASK_STYLES: Record<string, { fill: string; font: string }> = {
  TODO: { fill: "FF38761D", font: "FFFFFFFF" },
  REPORT: { fill: "FF38761D", font: "FFFFFFFF" },
  "NOT SENT": { fill: "FFFF0000", font: "FF000000" },
  ABSENT: { fill: "FF808080", font: "FFFFFFFF" },
  SUSPENSION: { fill: "FFFFFFFF", font: "FF000000" },
  "PUBLIC HOLIDAY": { fill: "FFFFFFFF", font: "FF000000" },
  "PAID LEAVE": { fill: "FFFFFFFF", font: "FF000000" },
  "UNPAID LEAVE": { fill: "FFFFFFFF", font: "FF000000" },
  CDS: { fill: "FFFFFFFF", font: "FF000000" },
  "NOT JOINED": { fill: "FFFFFFFF", font: "FF000000" },
  RESIGNED: { fill: "FFFFFFFF", font: "FF000000" },
  "CONTRACT ENDED": { fill: "FFFFFFFF", font: "FF000000" },
};

const TASK_TODO_DROPDOWN = [
  "TODO",
  "NOT SENT",
  "ABSENT",
  "SUSPENSION",
  "PUBLIC HOLIDAY",
  "PAID LEAVE",
  "UNPAID LEAVE",
  "CDS",
  "NOT JOINED",
  "RESIGNED",
  "CONTRACT ENDED",
];

const TASK_REPORT_DROPDOWN = [
  "REPORT",
  "NOT SENT",
  "ABSENT",
  "SUSPENSION",
  "PUBLIC HOLIDAY",
  "PAID LEAVE",
  "UNPAID LEAVE",
  "CDS",
  "NOT JOINED",
  "RESIGNED",
  "CONTRACT ENDED",
];

function applySheetChrome(sheet: Worksheet, headers: string[]) {
  sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 0,
    fitToHeight: 1,
    printTitlesRow: "1:1",
    printTitlesColumn: "A:B",
  };

  sheet.getColumn(1).width = 24;
  sheet.getColumn(2).width = 14;
  for (let i = 2; i < headers.length; i++) {
    const labelLen = headers[i]?.length ?? 10;
    sheet.getColumn(i + 1).width = Math.min(30, Math.max(16, labelLen + 3));
  }

  const headerRow = sheet.getRow(1);
  headerRow.height = 22;
  headers.forEach((_header, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.font = makeFont("FF000000", true);
    cell.fill = solidFill("FFF3F4F6");
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: "middle", horizontal: idx < 2 ? "left" : "left" };
  });
}

function addCellIsConditionalFormatting(
  sheet: Worksheet,
  ref: string,
  styles: Record<string, { fill: string; font: string }>,
) {
  const entries = Object.entries(styles);
  sheet.addConditionalFormatting({
    ref,
    rules: entries.map(([label, style], idx) => ({
      type: "cellIs",
      operator: "equal",
      priority: idx + 1,
      formulae: [`"${label}"`],
      style: {
        fill: solidFill(style.fill),
        font: makeFont(style.font, false),
      },
    })),
  });
}

function triggerDownload(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildAttendanceWorkbook(
  ExcelJS: typeof import("exceljs"),
  sheetData: AttendanceDailySheet,
  sheetName = "Attendance",
): Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ASPOM Staff Portal";
  workbook.created = new Date();
  const safeSheetName = sheetName.slice(0, 31).replace(/[\\/*?:[\]]/g, "_");
  const sheet = workbook.addWorksheet(safeSheetName);

  const { employees, dailyRows, dailyRowCount, extraTotals } = sheetData;
  const headers = ["Day", "Date", ...employees.map((e) => e.name)];
  sheet.addRow(headers);
  applySheetChrome(sheet, headers);

  for (let i = 0; i < dailyRowCount; i++) {
    const rowData = dailyRows[i];
    const excelRow = sheet.addRow([
      rowData.day ?? "",
      rowData.date ?? "",
      ...employees.map((e) => rowData[e.id] ?? ""),
    ]);

    excelRow.getCell(1).border = THIN_BORDER;
    excelRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    excelRow.getCell(2).border = THIN_BORDER;
    excelRow.getCell(2).alignment = { vertical: "middle", horizontal: "right" };

    employees.forEach((emp, empIdx) => {
      const value = rowData[emp.id] ?? "";
      const cell = excelRow.getCell(empIdx + 3);
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "center" };
      const style = ATTENDANCE_STYLES[value];
      if (style) {
        cell.fill = solidFill(style.fill);
        cell.font = makeFont(style.font, false);
      }
    });
  }

  if (dailyRowCount > 0 && employees.length > 0) {
    const lastColLetter = excelColumnLetter(employees.length + 2);
    const dataRange = `C2:${lastColLetter}${dailyRowCount + 1}`;
    addCellIsConditionalFormatting(sheet, dataRange, ATTENDANCE_STYLES);

    const dropdownFormula = `"${ATTENDANCE_DROPDOWN_VALUES.join(",")}"`;
    for (let r = 2; r <= dailyRowCount + 1; r++) {
      for (let c = 3; c <= employees.length + 2; c++) {
        sheet.getCell(r, c).dataValidation = {
          type: "list",
          allowBlank: true,
          showErrorMessage: false,
          formulae: [dropdownFormula],
        };
      }
    }

    // 2 blank rows before totals
    sheet.addRow([]);
    sheet.addRow([]);

    const countStatus = (empId: string, status: string) =>
      dailyRows.reduce((sum, row) => sum + (row[empId] === status ? 1 : 0), 0);

    const rowIndexByStatus = new Map<string, number>();
    const totalSpecs: Array<{
      label: string;
      status: string;
      mode: "countif" | "leaveSum" | "halfDay" | "lateClockOut";
      highlightRed?: boolean;
    }> = [
      { label: "TOTAL - Early", status: "Early", mode: "countif" },
      { label: "TOTAL - Absent", status: "Absent", mode: "countif" },
      { label: "TOTAL - Late", status: "Late", mode: "countif", highlightRed: true },
      { label: "TOTAL - Late (Permitted)", status: "Late (Permitted)", mode: "countif" },
      { label: "TOTAL - Paid Leave", status: "Paid Leave", mode: "countif" },
      { label: "TOTAL - Unpaid Leave", status: "Unpaid Leave", mode: "countif" },
      { label: "TOTAL - Work From Home", status: "Work From Home", mode: "countif" },
      { label: "TOTAL - Suspension", status: "Suspension", mode: "countif" },
      { label: "TOTAL - Public Holiday", status: "Public Holiday", mode: "countif" },
      { label: "TOTAL - CDS", status: "CDS", mode: "countif" },
      { label: "TOTAL - Not Joined", status: "Not Joined", mode: "countif" },
      { label: "TOTAL - Resigned", status: "Resigned", mode: "countif" },
      { label: "TOTAL - Contract Ended", status: "Contract Ended", mode: "countif" },
      { label: "TOTAL - Leave", status: "Leave", mode: "leaveSum" },
      { label: "TOTAL - Half Day", status: "Half Day", mode: "halfDay" },
      { label: "TOTAL - Late Clock Out", status: "Late Clock Out", mode: "lateClockOut" },
    ];

    const startDataRow = 2;
    const endDataRow = dailyRowCount + 1;

    for (const spec of totalSpecs) {
      const row = sheet.addRow([spec.label, ""]);
      const rowNum = row.number;
      rowIndexByStatus.set(spec.status, rowNum);

      const labelCell = row.getCell(1);
      labelCell.font = makeFont(spec.highlightRed ? "FFFFFFFF" : "FF000000", true);
      labelCell.border = THIN_BORDER;
      if (spec.highlightRed) labelCell.fill = solidFill("FFC00000");

      const dateCell = row.getCell(2);
      dateCell.border = THIN_BORDER;
      if (spec.highlightRed) dateCell.fill = solidFill("FFC00000");

      employees.forEach((emp, empIdx) => {
        const colIdx = empIdx + 3;
        const colLetter = excelColumnLetter(colIdx);
        const cell = row.getCell(colIdx);
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = makeFont(spec.highlightRed ? "FFFFFFFF" : "FF000000", Boolean(spec.highlightRed));
        if (spec.highlightRed) cell.fill = solidFill("FFC00000");

        if (spec.mode === "countif") {
          cell.value = {
            formula: `COUNTIF(${colLetter}${startDataRow}:${colLetter}${endDataRow},"${spec.status}")`,
            result: countStatus(emp.id, spec.status),
          };
        } else if (spec.mode === "leaveSum") {
          const paidRow = rowIndexByStatus.get("Paid Leave")!;
          const unpaidRow = rowIndexByStatus.get("Unpaid Leave")!;
          const result = countStatus(emp.id, "Paid Leave") + countStatus(emp.id, "Unpaid Leave");
          cell.value = {
            formula: `${colLetter}${paidRow}+${colLetter}${unpaidRow}`,
            result,
          };
        } else if (spec.mode === "halfDay") {
          cell.value = extraTotals.get(emp.id)?.halfDays ?? 0;
        } else if (spec.mode === "lateClockOut") {
          cell.value = extraTotals.get(emp.id)?.lateClockOuts ?? 0;
        }
      });
    }
  }

  return workbook;
}

export interface TaskDailyExcelInput {
  employees: ExportEmployee[];
  dailyRows: Record<string, string | number>[];
  dailyRowCount: number;
}

export function buildTaskDailyWorkbook(
  ExcelJS: typeof import("exceljs"),
  sheetData: TaskDailyExcelInput,
  sheetName = "Daily Tasks",
): Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ASPOM Staff Portal";
  workbook.created = new Date();
  const safeSheetName = sheetName.slice(0, 31).replace(/[\\/*?:[\]]/g, "_");
  const sheet = workbook.addWorksheet(safeSheetName);

  const { employees, dailyRows, dailyRowCount } = sheetData;
  const headers = [
    "Day",
    "Date",
    ...employees.flatMap((emp) => [`${emp.name} (Todo)`, `${emp.name} (Report)`]),
  ];
  sheet.addRow(headers);
  applySheetChrome(sheet, headers);

  for (let i = 0; i < dailyRowCount; i++) {
    const rowData = dailyRows[i];
    const excelRow = sheet.addRow([
      rowData.day ?? "",
      rowData.date ?? "",
      ...employees.flatMap((emp) => [
        rowData[`${emp.id}_todo`] ?? "",
        rowData[`${emp.id}_report`] ?? "",
      ]),
    ]);

    excelRow.getCell(1).border = THIN_BORDER;
    excelRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    excelRow.getCell(2).border = THIN_BORDER;
    excelRow.getCell(2).alignment = { vertical: "middle", horizontal: "right" };

    employees.forEach((emp, empIdx) => {
      const todoCol = empIdx * 2 + 3;
      const reportCol = todoCol + 1;
      for (const [colIdx, val] of [
        [todoCol, String(rowData[`${emp.id}_todo`] ?? "")],
        [reportCol, String(rowData[`${emp.id}_report`] ?? "")],
      ] as const) {
        const cell = excelRow.getCell(colIdx);
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: "middle", horizontal: "left" };
        const style = TASK_STYLES[val];
        if (style) {
          cell.fill = solidFill(style.fill);
          cell.font = makeFont(style.font, false);
        }
      }
    });
  }

  if (dailyRowCount > 0 && employees.length > 0) {
    const lastColIdx = employees.length * 2 + 2;
    const lastColLetter = excelColumnLetter(lastColIdx);
    const dataRange = `C2:${lastColLetter}${dailyRowCount + 1}`;
    addCellIsConditionalFormatting(sheet, dataRange, TASK_STYLES);

    const todoList = `"${TASK_TODO_DROPDOWN.join(",")}"`;
    const reportList = `"${TASK_REPORT_DROPDOWN.join(",")}"`;
    for (let r = 2; r <= dailyRowCount + 1; r++) {
      for (let empIdx = 0; empIdx < employees.length; empIdx++) {
        const todoCol = empIdx * 2 + 3;
        sheet.getCell(r, todoCol).dataValidation = {
          type: "list",
          allowBlank: true,
          showErrorMessage: false,
          formulae: [todoList],
        };
        sheet.getCell(r, todoCol + 1).dataValidation = {
          type: "list",
          allowBlank: true,
          showErrorMessage: false,
          formulae: [reportList],
        };
      }
    }

    // 2 blank rows before totals
    sheet.addRow([]);
    sheet.addRow([]);

    const headingRow = sheet.addRow(["TOTALS", ""]);
    headingRow.getCell(1).font = makeFont("FF000000", true);
    headingRow.getCell(1).border = THIN_BORDER;
    headingRow.getCell(2).border = THIN_BORDER;
    employees.forEach((emp, empIdx) => {
      const col = empIdx * 2 + 3;
      const cell = headingRow.getCell(col);
      cell.value = emp.name;
      cell.font = makeFont("FF000000", true);
      cell.border = THIN_BORDER;
      headingRow.getCell(col + 1).border = THIN_BORDER;
    });

    const startDataRow = 2;
    const endDataRow = dailyRowCount + 1;

    const countPair = (empId: string, kind: "todo" | "report", status: string) =>
      dailyRows.reduce((sum, row) => sum + (row[`${empId}_${kind}`] === status ? 1 : 0), 0);

    const countEither = (empId: string, status: string) =>
      dailyRows.reduce(
        (sum, row) =>
          sum +
          (row[`${empId}_todo`] === status || row[`${empId}_report`] === status ? 1 : 0),
        0,
      );

    const addTotalRow = (
      label: string,
      makeCellValue: (emp: ExportEmployee, todoCol: string, reportCol: string) => { formula: string; result: number },
      bold = false,
    ) => {
      const row = sheet.addRow([label, ""]);
      row.getCell(1).font = makeFont("FF000000", bold);
      row.getCell(1).border = THIN_BORDER;
      row.getCell(2).border = THIN_BORDER;
      employees.forEach((emp, empIdx) => {
        const todoColIdx = empIdx * 2 + 3;
        const todoColLetter = excelColumnLetter(todoColIdx);
        const reportColLetter = excelColumnLetter(todoColIdx + 1);
        const cell = row.getCell(todoColIdx);
        cell.value = makeCellValue(emp, todoColLetter, reportColLetter);
        cell.font = makeFont("FF000000", bold);
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: "middle", horizontal: "right" };
        row.getCell(todoColIdx + 1).border = THIN_BORDER;
      });
      return row.number;
    };

    addTotalRow("Total Todo sent", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"TODO")`,
      result: countPair(emp.id, "todo", "TODO"),
    }));
    addTotalRow("Total report sent", (emp, _todoCol, reportCol) => ({
      formula: `COUNTIF(${reportCol}${startDataRow}:${reportCol}${endDataRow},"REPORT")`,
      result: countPair(emp.id, "report", "REPORT"),
    }));
    const todoMissedRow = addTotalRow("Total Todo missed", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"NOT SENT")`,
      result: countPair(emp.id, "todo", "NOT SENT"),
    }));
    const reportMissedRow = addTotalRow("Total report missed", (emp, _todoCol, reportCol) => ({
      formula: `COUNTIF(${reportCol}${startDataRow}:${reportCol}${endDataRow},"NOT SENT")`,
      result: countPair(emp.id, "report", "NOT SENT"),
    }));
    addTotalRow(
      "TOTAL",
      (emp, todoCol) => ({
        formula: `SUM(${todoCol}${todoMissedRow}:${todoCol}${reportMissedRow})`,
        result: countPair(emp.id, "todo", "NOT SENT") + countPair(emp.id, "report", "NOT SENT"),
      }),
      true,
    );
    addTotalRow("Total days absent", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"ABSENT")`,
      result: countEither(emp.id, "ABSENT"),
    }));
    addTotalRow("Total suspension days", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"SUSPENSION")`,
      result: countPair(emp.id, "todo", "SUSPENSION"),
    }));
    addTotalRow("Total public holidays", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"PUBLIC HOLIDAY")`,
      result: countEither(emp.id, "PUBLIC HOLIDAY"),
    }));
    const paidLeaveRow = addTotalRow("Total paid leave", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"PAID LEAVE")`,
      result: countPair(emp.id, "todo", "PAID LEAVE"),
    }));
    const unpaidLeaveRow = addTotalRow("Total unpaid leave", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"UNPAID LEAVE")`,
      result: countPair(emp.id, "todo", "UNPAID LEAVE"),
    }));
    addTotalRow("Total leave", (emp, todoCol) => ({
      formula: `${todoCol}${paidLeaveRow}+${todoCol}${unpaidLeaveRow}`,
      result: countPair(emp.id, "todo", "PAID LEAVE") + countPair(emp.id, "todo", "UNPAID LEAVE"),
    }));
    addTotalRow("Total CDS days", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"CDS")`,
      result: countPair(emp.id, "todo", "CDS"),
    }));
    addTotalRow("Total days not joined", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"NOT JOINED")`,
      result: countPair(emp.id, "todo", "NOT JOINED"),
    }));
    addTotalRow("Total days resigned", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"RESIGNED")`,
      result: countPair(emp.id, "todo", "RESIGNED"),
    }));
    addTotalRow("Total days contract ended", (emp, todoCol) => ({
      formula: `COUNTIF(${todoCol}${startDataRow}:${todoCol}${endDataRow},"CONTRACT ENDED")`,
      result: countPair(emp.id, "todo", "CONTRACT ENDED"),
    }));
  }

  return workbook;
}

export function buildFlatTableWorkbook<T>(
  ExcelJS: typeof import("exceljs"),
  rows: T[],
  columns: ExportColumn<T>[],
  sheetName = "Export",
): Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ASPOM Staff Portal";
  workbook.created = new Date();
  const safeSheetName = sheetName.slice(0, 31).replace(/[\\/*?:[\]]/g, "_");
  const sheet = workbook.addWorksheet(safeSheetName);

  const headers = columns.map((col) => col.header);
  sheet.addRow(headers);
  const headerRow = sheet.getRow(1);
  headers.forEach((header, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.font = makeFont("FF000000", true);
    cell.fill = solidFill("FFF3F4F6");
    cell.border = THIN_BORDER;
    sheet.getColumn(idx + 1).width = Math.max(16, Math.min(36, header.length + 4));
  });

  for (const row of rows) {
    const values = columns.map((col) => {
      const value = typeof col.key === "function" ? col.key(row) : row[col.key];
      return value ?? "";
    });
    const excelRow = sheet.addRow(values);
    for (let i = 1; i <= columns.length; i++) {
      excelRow.getCell(i).border = THIN_BORDER;
    }
  }

  return workbook;
}

export async function exportAttendanceToExcel(
  sheetData: AttendanceDailySheet,
  filename: string,
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = buildAttendanceWorkbook(ExcelJS, sheetData, "Attendance");
  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, filename);
}

export async function exportTaskDailyToExcel(
  sheetData: TaskDailyExcelInput,
  filename: string,
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = buildTaskDailyWorkbook(ExcelJS, sheetData, "Daily Tasks");
  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, filename);
}

export async function exportFlatTableToExcel<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  filename: string,
  sheetName = "Export",
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const workbook = buildFlatTableWorkbook(ExcelJS, rows, columns, sheetName);
  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, filename);
}
