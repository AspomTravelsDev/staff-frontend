import type { ExportColumn } from "./utils/export";

import {
  approvedLeavePayStatus,
  employmentBoundaryStatus,
  isNyscCdsDay,
  isPublicHoliday,
  isSuspendedOnDate,
  type ExportEmployee,
  type ExportLeave,
  type ExportPublicHoliday,
  type ExportSuspension,
} from "./export-confirmation";

type DailyStatus =
  | "TODO"
  | "REPORT"
  | "NOT SENT"
  | "ABSENT"
  | "SUSPENSION"
  | "PUBLIC HOLIDAY"
  | "LEAVE"
  | "NOT JOINED"
  | "RESIGNED"
  | "CONTRACT ENDED"
  | "CDS"
  | "";
type SheetRow = Record<string, string | number>;
type Employee = ExportEmployee;
interface TaskRecord { user_id: string; date: string; first_saved_at: string | null; report_submitted_at: string | null }
interface Attendance { user_id: string; clock_in_at: string }
interface WorkFromHome { user_id: string; start_date: string; end_date: string }
type Leave = ExportLeave;

function lagosDate(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function buildTaskDailySheet({
  employees,
  records = [],
  attendance = [],
  leaves = [],
  workFromHome = [],
  suspensions = [],
  publicHolidays = [],
  startDate,
  endDate,
  today,
}: {
  employees: Employee[];
  records?: TaskRecord[];
  attendance?: Attendance[];
  leaves?: Leave[];
  workFromHome?: WorkFromHome[];
  suspensions?: ExportSuspension[];
  publicHolidays?: ExportPublicHoliday[];
  startDate: string;
  endDate: string;
  today?: string;
}) {
  const todayIso = today || lagosDate(new Date().toISOString());
  const recordMap = new Map(records.map(record => [`${record.date}_${record.user_id}`, record]));
  const present = new Set(attendance.map(record => `${lagosDate(record.clock_in_at)}_${record.user_id}`));
  const totals = new Map(
    employees.map(employee => [
      employee.id,
      {
        todoSent: 0,
        reportSent: 0,
        todoMissed: 0,
        reportMissed: 0,
        totalMissed: 0,
        absent: 0,
        suspension: 0,
        publicHoliday: 0,
        notJoined: 0,
        resigned: 0,
        contractEnded: 0,
        cds: 0,
        leave: 0,
        paidLeave: 0,
        unpaidLeave: 0,
      },
    ]),
  );
  const rows: SheetRow[] = [];
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    const weekday = current.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      const keyDate = current.toISOString().slice(0, 10);
      const [year, month, day] = keyDate.split("-");
      const row: SheetRow = {
        day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][weekday],
        date: `${day}/${month}/${year}`,
      };
      const holiday = isPublicHoliday(publicHolidays, keyDate);
      for (const employee of employees) {
        const key = `${keyDate}_${employee.id}`;
        const record = recordMap.get(key);
        const suspended = isSuspendedOnDate(employee.id, suspensions, keyDate);
        // endDate is the resumption date, so it is not a leave day.
        const leavePay = approvedLeavePayStatus(employee, leaves, keyDate);
        const onLeave = leavePay !== null;
        const onWfh = workFromHome.some(req => req.user_id === employee.id && req.start_date <= keyDate && keyDate <= req.end_date);
        const isPresent = present.has(key) || onWfh;
        const isFuture = Boolean(todayIso && keyDate > todayIso);
        const boundary = employmentBoundaryStatus(employee, keyDate);
        const boundaryStatus: DailyStatus | null =
          boundary === "Not Joined"
            ? "NOT JOINED"
            : boundary === "Contract Ended"
              ? "CONTRACT ENDED"
              : boundary === "Resigned"
                ? "RESIGNED"
                : null;
        const cdsDay = isNyscCdsDay(employee, keyDate);
        const fallbackStatus: DailyStatus = isFuture
          ? ""
          : (boundaryStatus ?? (cdsDay ? "CDS" : "ABSENT"));

        let todo: DailyStatus;
        let report: DailyStatus;
        if (suspended) {
          todo = "SUSPENSION";
          report = "SUSPENSION";
        } else if (onLeave) {
          todo = "LEAVE";
          report = "LEAVE";
        } else {
          todo = record?.first_saved_at
            ? "TODO"
            : isFuture
              ? ""
              : boundaryStatus
                ? boundaryStatus
                : holiday
                  ? "PUBLIC HOLIDAY"
                  : isPresent
                    ? "NOT SENT"
                    : fallbackStatus;
          report = record?.report_submitted_at
            ? "REPORT"
            : isFuture
              ? ""
              : boundaryStatus
                ? boundaryStatus
                : holiday
                  ? "PUBLIC HOLIDAY"
                  : isPresent
                    ? "NOT SENT"
                    : fallbackStatus;
        }

        const isLeaveCell = todo === "LEAVE";
        row[`${employee.id}_todo`] = isLeaveCell && leavePay ? leavePay.toUpperCase() : todo;
        row[`${employee.id}_report`] = isLeaveCell && leavePay ? leavePay.toUpperCase() : report;
        const count = totals.get(employee.id)!;
        if (todo === "TODO") count.todoSent++;
        if (report === "REPORT") count.reportSent++;
        if (todo === "NOT SENT") count.todoMissed++;
        if (report === "NOT SENT") count.reportMissed++;
        count.totalMissed = count.todoMissed + count.reportMissed;
        if (todo === "ABSENT" || report === "ABSENT") count.absent++;
        if (todo === "SUSPENSION" && report === "SUSPENSION") count.suspension++;
        if (todo === "PUBLIC HOLIDAY" || report === "PUBLIC HOLIDAY") count.publicHoliday++;
        if (todo === "NOT JOINED" && report === "NOT JOINED") count.notJoined++;
        if (todo === "RESIGNED" && report === "RESIGNED") count.resigned++;
        if (todo === "CONTRACT ENDED" && report === "CONTRACT ENDED") count.contractEnded++;
        if (todo === "CDS" && report === "CDS") count.cds++;
        if (isLeaveCell) count.leave++;
        if (isLeaveCell && leavePay === "Paid leave") count.paidLeave++;
        if (isLeaveCell && leavePay === "Unpaid leave") count.unpaidLeave++;
      }
      rows.push(row);
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  const dailyRowCount = rows.length;
  const dailyRows = rows.slice(0, dailyRowCount);
  if (dailyRowCount) {
    rows.push({ day: "", date: "" });
    const heading: SheetRow = { day: "TOTALS", date: "" };
    for (const employee of employees) heading[`${employee.id}_todo`] = employee.name;
    rows.push(heading);
    const metrics = [
      ["Total Todo sent", "todoSent"],
      ["Total report sent", "reportSent"],
      ["Total Todo missed", "todoMissed"],
      ["Total report missed", "reportMissed"],
      ["TOTAL", "totalMissed"],
      ["Total days absent", "absent"],
      ["Total suspension days", "suspension"],
      ["Total public holidays", "publicHoliday"],
      ["Total days not joined", "notJoined"],
      ["Total days resigned", "resigned"],
      ["Total days contract ended", "contractEnded"],
      ["Total CDS days", "cds"],
      ["Total leave", "leave"],
      ["Total paid leave", "paidLeave"],
      ["Total unpaid leave", "unpaidLeave"],
    ] as const;
    for (const [label, metric] of metrics) {
      const row: SheetRow = { day: label, date: "" };
      for (const employee of employees) row[`${employee.id}_todo`] = totals.get(employee.id)![metric];
      rows.push(row);
    }
  }
  const columns: ExportColumn<SheetRow>[] = [
    { header: "Day", key: "day" }, { header: "Date", key: "date" },
    ...employees.flatMap(employee => [
      { header: `${employee.name} (Todo)`, key: (row: SheetRow) => row[`${employee.id}_todo`] ?? "" },
      { header: `${employee.name} (Report)`, key: (row: SheetRow) => row[`${employee.id}_report`] ?? "" },
    ]),
  ];
  return { employees, dailyRows, rows, columns, dailyRowCount };
}
