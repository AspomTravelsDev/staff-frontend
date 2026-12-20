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
import type { ExportColumn } from "./utils/export";

export interface AttendanceMapEntry {
  clockInTime: number;
  status: "Early" | "Late" | "Late (Permitted)";
  lateClockOutAt?: string;
  isHalfDay: boolean;
}

export interface AttendanceWorkFromHome {
  user_id: string;
  start_date: string;
  end_date: string;
}

export const ATTENDANCE_TOTAL_STATUSES = [
  "Early",
  "Absent",
  "Late",
  "Late (Permitted)",
  "Paid Leave",
  "Unpaid Leave",
  "Work From Home",
  "Suspension",
  "Public Holiday",
  "CDS",
  "Not Joined",
  "Resigned",
  "Contract Ended",
  "Leave",
  "Half Day",
  "Late Clock Out",
] as const;

export const ATTENDANCE_DROPDOWN_VALUES = [
  "Early",
  "Late",
  "Late (Permitted)",
  "Absent",
  "Paid Leave",
  "Unpaid Leave",
  "Work From Home",
  "Suspension",
  "Public Holiday",
  "CDS",
  "Not Joined",
  "Resigned",
  "Contract Ended",
] as const;

export interface AttendanceDailySheet {
  employees: ExportEmployee[];
  dailyRows: Record<string, string>[];
  dailyRowCount: number;
  extraTotals: Map<string, { halfDays: number; lateClockOuts: number }>;
  csvRows: Record<string, string>[];
  csvColumns: ExportColumn<Record<string, string>>[];
}

export function buildAttendanceDailySheet({
  employees,
  attendanceMap,
  approvedLeaves = [],
  approvedWorkFromHome = [],
  suspensions = [],
  publicHolidays = [],
  startDate,
  endDate,
  today,
}: {
  employees: ExportEmployee[];
  attendanceMap: Map<string, AttendanceMapEntry>;
  approvedLeaves?: ExportLeave[];
  approvedWorkFromHome?: AttendanceWorkFromHome[];
  suspensions?: ExportSuspension[];
  publicHolidays?: ExportPublicHoliday[];
  startDate: string;
  endDate: string;
  today?: string;
}): AttendanceDailySheet {
  const dailyRows: Record<string, string>[] = [];
  const extraTotals = new Map<string, { halfDays: number; lateClockOuts: number }>();

  if (startDate && endDate) {
    const [sYear, sMonth, sDay] = startDate.split("-").map(Number);
    const [eYear, eMonth, eDay] = endDate.split("-").map(Number);
    const startDateObj = new Date(sYear, sMonth - 1, sDay);
    const endDateObj = new Date(eYear, eMonth - 1, eDay);
    const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const todayLagos = today ?? "";

    const curr = new Date(startDateObj);
    while (curr <= endDateObj) {
      if (curr.getDay() === 0 || curr.getDay() === 6) {
        curr.setDate(curr.getDate() + 1);
        continue;
      }

      const y = curr.getFullYear();
      const m = String(curr.getMonth() + 1).padStart(2, "0");
      const dStr = String(curr.getDate()).padStart(2, "0");
      const dateKey = `${y}-${m}-${dStr}`;
      const formattedDate = `${dStr}/${m}/${y}`;
      const dayName = daysOfWeek[curr.getDay()];

      const row: Record<string, string> = {
        day: dayName,
        date: formattedDate,
      };

      const holiday = isPublicHoliday(publicHolidays, dateKey);

      for (const emp of employees) {
        const key = `${dateKey}_${emp.id}`;
        const record = attendanceMap.get(key);
        const boundary = employmentBoundaryStatus(emp, dateKey);
        const suspended = isSuspendedOnDate(emp.id, suspensions, dateKey);
        const leavePay = approvedLeavePayStatus(emp, approvedLeaves, dateKey);
        const onApprovedLeave = leavePay !== null;
        const onApprovedWfh = approvedWorkFromHome.some(
          (request) => request.user_id === emp.id && request.start_date <= dateKey && dateKey <= request.end_date,
        );
        const isFuture = Boolean(todayLagos && dateKey > todayLagos);
        const cds = isNyscCdsDay(emp, dateKey);

        let status = "";
        if (boundary) {
          status = boundary;
        } else if (suspended) {
          status = "Suspension";
        } else if (onApprovedLeave) {
          status = leavePay === "Paid leave" ? "Paid Leave" : "Unpaid Leave";
        } else if (holiday && !record) {
          status = "Public Holiday";
        } else if (onApprovedWfh) {
          status = "Work From Home";
        } else if (record?.status) {
          status = record.status;
        } else if (!isFuture) {
          status = cds ? "CDS" : "Absent";
        }

        row[emp.id] = status;

        const totals = extraTotals.get(emp.id) ?? { halfDays: 0, lateClockOuts: 0 };
        if (record?.isHalfDay && !boundary && !suspended && !onApprovedLeave && !onApprovedWfh) {
          totals.halfDays++;
        }
        if (record?.lateClockOutAt) {
          totals.lateClockOuts++;
        }
        extraTotals.set(emp.id, totals);
      }

      dailyRows.push(row);
      curr.setDate(curr.getDate() + 1);
    }
  }

  const csvRows: Record<string, string>[] = [...dailyRows];
  if (dailyRows.length > 0) {
    const statusTotals = new Map<string, Record<string, number>>();
    for (const status of ATTENDANCE_TOTAL_STATUSES) statusTotals.set(status, {});
    for (const emp of employees) {
      for (const row of dailyRows) {
        const status = row[emp.id];
        const counts = statusTotals.get(status);
        if (counts) counts[emp.id] = (counts[emp.id] || 0) + 1;
        if (status === "Paid Leave" || status === "Unpaid Leave") {
          const leaveCounts = statusTotals.get("Leave")!;
          leaveCounts[emp.id] = (leaveCounts[emp.id] || 0) + 1;
        }
      }
    }
    for (const status of ATTENDANCE_TOTAL_STATUSES) {
      const row: Record<string, string> = { day: `TOTAL - ${status}`, date: "" };
      for (const emp of employees) {
        row[emp.id] = String(
          status === "Half Day"
            ? extraTotals.get(emp.id)?.halfDays ?? 0
            : status === "Late Clock Out"
              ? extraTotals.get(emp.id)?.lateClockOuts ?? 0
              : statusTotals.get(status)?.[emp.id] || 0,
        );
      }
      csvRows.push(row);
    }
  }

  const csvColumns: ExportColumn<Record<string, string>>[] = [
    { header: "Day", key: "day" },
    { header: "Date", key: "date" },
    ...employees.map((emp) => ({
      header: emp.name,
      key: (row: Record<string, string>) => row[emp.id] ?? "",
    })),
  ];

  return {
    employees,
    dailyRows,
    dailyRowCount: dailyRows.length,
    extraTotals,
    csvRows,
    csvColumns,
  };
}
