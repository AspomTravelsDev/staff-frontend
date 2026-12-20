import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { actionLoader } from "./api/action-test-utils.mjs";

const { buildAttendanceDailySheet } = actionLoader(() => {}).load("lib/attendance-export.ts");
const { buildTaskDailySheet } = actionLoader(() => {}).load("lib/task-daily-export.ts");
const { buildAttendanceWorkbook, buildTaskDailyWorkbook, excelColumnLetter } = actionLoader(() => {}).load(
  "lib/utils/excel-export.ts",
);

test("excelColumnLetter handles columns beyond Z", () => {
  assert.equal(excelColumnLetter(1), "A");
  assert.equal(excelColumnLetter(26), "Z");
  assert.equal(excelColumnLetter(27), "AA");
  assert.equal(excelColumnLetter(52), "AZ");
  assert.equal(excelColumnLetter(53), "BA");
});

test("attendance workbook writes formulas, frozen panes, conditional formatting, dropdowns, and pre-calculated extras", async () => {
  const attendanceMap = new Map([
    ["2026-11-02_a", { clockInTime: 1, status: "Early", isHalfDay: true, lateClockOutAt: "2026-11-02T20:30:00Z" }],
    ["2026-11-03_a", { clockInTime: 2, status: "Late", isHalfDay: false }],
  ]);

  const sheetData = buildAttendanceDailySheet({
    employees: [{ id: "a", name: "Ada Obi" }],
    attendanceMap,
    suspensions: [{ employeeId: "a", startDate: "2026-11-04", endDate: "2026-11-04" }],
    publicHolidays: [{ id: "h1", date: "2026-11-05", name: "Holiday" }],
    startDate: "2026-11-02",
    endDate: "2026-11-06",
    today: "2026-11-06",
  });

  assert.equal(sheetData.dailyRowCount, 5);
  assert.deepEqual(
    sheetData.dailyRows.map((row) => row.a),
    ["Early", "Late", "Suspension", "Public Holiday", "Absent"],
  );

  const workbook = buildAttendanceWorkbook(ExcelJS, sheetData, "Attendance");
  const buffer = await workbook.xlsx.writeBuffer();

  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(buffer);
  const ws = reloaded.getWorksheet("Attendance");
  assert.ok(ws);

  // Frozen at C2
  assert.equal(ws.views[0].state, "frozen");
  assert.equal(ws.views[0].xSplit, 2);
  assert.equal(ws.views[0].ySplit, 1);

  // Date formatted DD/MM/YYYY
  assert.equal(ws.getCell("B2").value, "02/11/2026");

  // Conditional formatting & data validation present
  assert.ok(ws.conditionalFormattings.length >= 1);
  assert.equal(ws.getCell("C2").dataValidation?.type, "list");

  // Find totals rows
  const byLabel = new Map();
  for (let r = 1; r <= ws.rowCount; r++) {
    const label = ws.getCell(r, 1).value;
    if (typeof label === "string" && label.startsWith("TOTAL - ")) {
      byLabel.set(label, ws.getCell(r, 3).value);
    }
  }

  assert.equal(byLabel.get("TOTAL - Early").formula, 'COUNTIF(C2:C6,"Early")');
  assert.equal(byLabel.get("TOTAL - Early").result, 1);
  assert.equal(byLabel.get("TOTAL - Late").formula, 'COUNTIF(C2:C6,"Late")');
  assert.equal(byLabel.get("TOTAL - Late").result, 1);
  assert.equal(byLabel.get("TOTAL - Suspension").result, 1);
  assert.equal(byLabel.get("TOTAL - Public Holiday").result, 1);
  assert.equal(byLabel.get("TOTAL - Absent").result, 1);
  assert.equal(byLabel.get("TOTAL - Half Day"), 1);
  assert.equal(byLabel.get("TOTAL - Late Clock Out"), 1);
});

test("task daily workbook writes COUNTIF and SUM formulas with cached results", async () => {
  const sheetData = buildTaskDailySheet({
    employees: [{ id: "a", name: "Ada Obi" }],
    startDate: "2026-11-02",
    endDate: "2026-11-06",
    today: "2026-11-06",
    records: [
      { user_id: "a", date: "2026-11-02", first_saved_at: "2026-11-02T09:00:00Z", report_submitted_at: null },
    ],
    attendance: [
      { user_id: "a", clock_in_at: "2026-11-02T08:30:00Z" },
      { user_id: "a", clock_in_at: "2026-11-03T08:30:00Z" },
    ],
    suspensions: [{ employeeId: "a", startDate: "2026-11-04", endDate: "2026-11-04" }],
    publicHolidays: [{ id: "h1", date: "2026-11-05", name: "Holiday" }],
  });

  const workbook = buildTaskDailyWorkbook(ExcelJS, sheetData, "Daily Tasks");
  const buffer = await workbook.xlsx.writeBuffer();

  const reloaded = new ExcelJS.Workbook();
  await reloaded.xlsx.load(buffer);
  const ws = reloaded.getWorksheet("Daily Tasks");
  assert.ok(ws);

  const byLabel = new Map();
  for (let r = 1; r <= ws.rowCount; r++) {
    const label = ws.getCell(r, 1).value;
    if (typeof label === "string") {
      byLabel.set(label, ws.getCell(r, 3).value);
    }
  }

  assert.equal(byLabel.get("Total Todo sent").formula, 'COUNTIF(C2:C6,"TODO")');
  assert.equal(byLabel.get("Total Todo sent").result, 1);
  assert.equal(byLabel.get("Total Todo missed").formula, 'COUNTIF(C2:C6,"NOT SENT")');
  assert.equal(byLabel.get("Total Todo missed").result, 1);
  assert.equal(byLabel.get("Total report missed").formula, 'COUNTIF(D2:D6,"NOT SENT")');
  assert.equal(byLabel.get("Total report missed").result, 2);
  assert.match(byLabel.get("TOTAL").formula, /^SUM\(C\d+:C\d+\)$/);
  assert.equal(byLabel.get("TOTAL").result, 3);
  assert.equal(byLabel.get("Total suspension days").result, 1);
  assert.equal(byLabel.get("Total public holidays").result, 1);
  assert.equal(byLabel.get("Total days absent").result, 1);
});
