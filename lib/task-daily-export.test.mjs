import test from "node:test";
import assert from "node:assert/strict";
import { actionLoader } from "./api/action-test-utils.mjs";

const { buildTaskDailySheet } = actionLoader(() => {}).load("lib/task-daily-export.ts");
const employees = [{ id: "a", name: "Ada" }, { id: "b", name: "Bola" }];
const record = (date, report = true) => ({ user_id: "a", date, first_saved_at: date, report_submitted_at: report ? date : null });

test("leave exports split paid and unpaid days without employment metadata", () => {
  const sheet = buildTaskDailySheet({
    employees: [{ id: "a", name: "Ada", joinDate: "2026-04-20", contract_type: "full_time" }],
    startDate: "2026-10-19", endDate: "2026-10-23",
    leaves: [{ employeeId: "a", status: "Approved", type: "Sick", startDate: "2026-10-19", endDate: "2026-10-26" }],
  });
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.a_todo), ["UNPAID LEAVE", "UNPAID LEAVE", "PAID LEAVE", "PAID LEAVE", "PAID LEAVE"]);
  assert.equal(sheet.rows.find(row => row.day === "Total paid leave").a_todo, 3);
  assert.equal(sheet.rows.find(row => row.day === "Total unpaid leave").a_todo, 2);
  assert.ok(!sheet.rows.some(row => /Confirmation|Employment type|Joining date/.test(row.day)));
});

test("weekday export has leave totals with one value per employee and no duplicated leave/absence", () => {
  const sheet = buildTaskDailySheet({ employees, startDate: "2026-10-19", endDate: "2026-10-25",
    records: [record("2026-10-19"), record("2026-10-20", false), record("2026-10-24"), record("2026-10-25")],
    attendance: ["2026-10-19", "2026-10-20"].map(date => ({ user_id: "a", clock_in_at: `${date}T08:00:00Z` })),
    leaves: [
      { employeeId: "a", status: "Approved", startDate: "2026-10-21", endDate: "2026-10-23" },
      { employeeId: "b", status: "Approved", startDate: "2026-10-23", endDate: "2026-10-26" },
      { employeeId: "b", status: "Pending", startDate: "2026-10-20", endDate: "2026-10-21" },
    ],
  });
  assert.equal(sheet.dailyRowCount, 5);
  assert.ok(sheet.rows.every(row => !["Sat", "Sun"].includes(row.day)));
  const totals = sheet.rows.filter(row => row.day.startsWith("Total ") || row.day === "TOTAL");
  assert.deepEqual(totals.map(row => row.day), [
    "Total Todo sent",
    "Total report sent",
    "Total Todo missed",
    "Total report missed",
    "TOTAL",
    "Total days absent",
    "Total suspension days",
    "Total public holidays",
    "Total days not joined",
    "Total days resigned",
    "Total days contract ended",
    "Total CDS days",
    "Total leave",
    "Total paid leave",
    "Total unpaid leave",
  ]);
  assert.deepEqual(totals.map(row => row.a_todo), [2, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 2, 0, 2]);
  assert.deepEqual(totals.map(row => row.b_todo), [0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 1, 0, 1]);
  for (const row of totals) {
    assert.equal(sheet.columns[3].key(row), "");
    assert.equal(sheet.columns[5].key(row), "");
  }
  assert.equal(sheet.rows[4].a_todo, "ABSENT"); // Resumption date is not leave.
});

test("clock-ins use Lagos dates and zero totals remain zero", () => {
  const sheet = buildTaskDailySheet({ employees: employees.slice(0, 1), startDate: "2026-10-19", endDate: "2026-10-19",
    attendance: [{ user_id: "a", clock_in_at: "2026-10-18T23:30:00Z" }],
  });
  assert.equal(sheet.rows[0].a_todo, "NOT SENT");
  assert.equal(sheet.rows.find(row => row.day === "Total Todo missed").a_todo, 1);
  assert.equal(sheet.columns[2].key(sheet.rows.find(row => row.day === "Total leave")), 0);
});

test("weekend-only ranges produce no exported rows or totals", () => {
  const sheet = buildTaskDailySheet({ employees, startDate: "2026-10-24", endDate: "2026-10-25" });
  assert.equal(sheet.dailyRowCount, 0);
  assert.equal(sheet.rows.length, 0);
});

test("overlapping approved leave is counted once per weekday", () => {
  const leave = { employeeId: "a", status: "Approved", startDate: "2026-10-19", endDate: "2026-10-22" };
  const sheet = buildTaskDailySheet({ employees, startDate: "2026-10-19", endDate: "2026-10-21", leaves: [leave, leave] });
  assert.equal(sheet.rows.find(row => row.day === "Total leave").a_todo, 3);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").a_todo, 0);
});

test("mid-month joiners show NOT JOINED before joinDate and are not counted absent", () => {
  const sheet = buildTaskDailySheet({
    employees: [{ id: "a", name: "Ada", joinDate: "2026-10-21" }],
    startDate: "2026-10-19",
    endDate: "2026-10-23",
    records: [record("2026-10-21")],
    attendance: [{ user_id: "a", clock_in_at: "2026-10-21T08:00:00Z" }],
  });
  assert.deepEqual(
    sheet.rows.slice(0, 5).map(row => row.a_todo),
    ["NOT JOINED", "NOT JOINED", "TODO", "ABSENT", "ABSENT"]
  );
  assert.equal(sheet.rows.find(row => row.day === "Total days not joined").a_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").a_todo, 2);
});

test("resigned and terminated staff show RESIGNED after exitDate and are not counted absent", () => {
  const sheet = buildTaskDailySheet({
    employees: [
      { id: "a", name: "Ada", exitDate: "2026-10-21", exit_type: "resignation" },
      { id: "b", name: "Bola", exit_date: "2026-10-20", exit_type: "termination" },
    ],
    startDate: "2026-10-19",
    endDate: "2026-10-23",
    records: [record("2026-10-19"), record("2026-10-22")],
    attendance: [
      { user_id: "a", clock_in_at: "2026-10-19T08:00:00Z" },
      { user_id: "a", clock_in_at: "2026-10-22T08:00:00Z" },
    ],
  });
  assert.deepEqual(
    sheet.rows.slice(0, 5).map(row => row.a_todo),
    ["TODO", "ABSENT", "ABSENT", "TODO", "RESIGNED"]
  );
  assert.deepEqual(
    sheet.rows.slice(0, 5).map(row => row.b_todo),
    ["ABSENT", "ABSENT", "RESIGNED", "RESIGNED", "RESIGNED"]
  );
  assert.equal(sheet.rows.find(row => row.day === "Total days resigned").a_todo, 1);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").a_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total days resigned").b_todo, 3);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").b_todo, 2);
});

test("future dates, contract_ended/laid_off exits, and approved WFH are handled accurately", () => {
  const sheet = buildTaskDailySheet({
    employees: [
      { id: "a", name: "Ada" },
      { id: "b", name: "Bola", exitDate: "2026-10-19", exit_type: "contract_ended" },
      { id: "c", name: "Chidi", exitDate: "2026-10-19", exit_type: "laid_off" },
    ],
    startDate: "2026-10-19",
    endDate: "2026-10-23",
    today: "2026-10-21",
    workFromHome: [{ user_id: "a", start_date: "2026-10-20", end_date: "2026-10-20" }],
  });

  // Ada: Mon=ABSENT, Tue(WFH)=NOT SENT, Wed=ABSENT, Thu/Fri(future)=""
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.a_todo), ["ABSENT", "NOT SENT", "ABSENT", "", ""]);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").a_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total Todo missed").a_todo, 1);

  // Bola (contract_ended): Mon=ABSENT, Tue/Wed=CONTRACT ENDED, Thu/Fri(future)=""
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.b_todo), ["ABSENT", "CONTRACT ENDED", "CONTRACT ENDED", "", ""]);
  assert.equal(sheet.rows.find(row => row.day === "Total days contract ended").b_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").b_todo, 1);

  // Chidi (laid_off): Mon=ABSENT, Tue/Wed=RESIGNED, Thu/Fri(future)=""
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.c_todo), ["ABSENT", "RESIGNED", "RESIGNED", "", ""]);
  assert.equal(sheet.rows.find(row => row.day === "Total days resigned").c_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").c_todo, 1);
});

test("NYSC corps members show CDS on their assigned weekday without counting absent", () => {
  // 2026-10-19 (Mon) .. 2026-10-23 (Fri)
  const sheet = buildTaskDailySheet({
    employees: [
      { id: "a", name: "Ada", contract_type: "nysc", cds_day: "tuesday" },
      { id: "b", name: "Bola", contract_type: "nysc", cds_day: "thursday" },
    ],
    startDate: "2026-10-19",
    endDate: "2026-10-23",
    today: "2026-10-23",
    records: [record("2026-10-20")], // Ada submitted on Tuesday despite CDS
  });

  // Ada: Tue=TODO (record overrides CDS), other weekdays absent
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.a_todo), ["ABSENT", "TODO", "ABSENT", "ABSENT", "ABSENT"]);
  assert.equal(sheet.rows.find(row => row.day === "Total CDS days").a_todo, 0);

  // Bola: Thu=CDS, other 4 weekdays absent
  assert.deepEqual(sheet.rows.slice(0, 5).map(row => row.b_todo), ["ABSENT", "ABSENT", "ABSENT", "CDS", "ABSENT"]);
  assert.equal(sheet.rows.find(row => row.day === "Total CDS days").b_todo, 1);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").b_todo, 4);
});

test("suspensions and public holidays are formatted and counted separately", () => {
  const sheet = buildTaskDailySheet({
    employees: [{ id: "a", name: "Ada" }],
    startDate: "2026-10-19",
    endDate: "2026-10-23",
    today: "2026-10-23",
    records: [record("2026-10-20")],
    suspensions: [{ employeeId: "a", startDate: "2026-10-21", endDate: "2026-10-22" }],
    publicHolidays: [
      { id: "h1", date: "2026-10-19", name: "Holiday One" },
      { id: "h2", date: "2026-10-20", name: "Holiday Two" },
    ],
  });

  // Mon=PUBLIC HOLIDAY, Tue=TODO/REPORT (record overrides holiday), Wed-Thu=SUSPENSION, Fri=ABSENT
  assert.equal(sheet.rows[0].date, "19/10/2026");
  assert.deepEqual(
    sheet.rows.slice(0, 5).map(row => row.a_todo),
    ["PUBLIC HOLIDAY", "TODO", "SUSPENSION", "SUSPENSION", "ABSENT"],
  );
  assert.equal(sheet.rows.find(row => row.day === "Total public holidays").a_todo, 1);
  assert.equal(sheet.rows.find(row => row.day === "Total suspension days").a_todo, 2);
  assert.equal(sheet.rows.find(row => row.day === "Total days absent").a_todo, 1);
});
