export interface ExportEmployee {
  id: string;
  name: string;
  joinDate?: string | null;
  exitDate?: string | null;
  exit_date?: string | null;
  exit_type?: string | null;
  contract_type?: string | null;
  cds_day?: string | null;
}

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export function isNyscCdsDay(employee: ExportEmployee, date: string): boolean {
  if (employee.contract_type?.trim().toLowerCase() !== "nysc") return false;
  const cdsDay = employee.cds_day?.trim().toLowerCase();
  if (!cdsDay || !["monday", "tuesday", "wednesday", "thursday", "friday"].includes(cdsDay)) {
    return false;
  }
  const iso = normalizeIsoDate(date);
  if (!iso) return false;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return WEEKDAY_NAMES[parsed.getUTCDay()] === cdsDay;
}

function normalizeIsoDate(value?: string | null): string | null {
  const iso = value?.slice(0, 10);
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

export function employmentBoundaryStatus(
  employee: ExportEmployee,
  date: string
): "Not Joined" | "Resigned" | "Contract Ended" | null {
  const joined = normalizeIsoDate(employee.joinDate);
  if (joined && date < joined) return "Not Joined";

  const exited = normalizeIsoDate(employee.exitDate ?? employee.exit_date);
  if (exited && date > exited) {
    const exitType = employee.exit_type?.trim().toLowerCase();
    if (exitType === "contract_ended") {
      return "Contract Ended";
    }
    return "Resigned";
  }

  return null;
}

/** Derived eligibility under the handbook rule, not a saved HR confirmation. */
export function confirmationStatus(employee: ExportEmployee, asOf: string): string {
  const type = employee.contract_type?.toLowerCase();
  if (type && ["intern", "nysc", "contract"].includes(type)) return "Not applicable";
  if (type !== "full_time") return "Needs review";
  const joined = employee.joinDate?.slice(0, 10);
  if (!joined || !/^\d{4}-\d{2}-\d{2}$/.test(joined)) return "Needs review";
  const date = new Date(`${joined}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== joined || joined > asOf) return "Needs review";
  // Clamp month-end anniversaries (e.g. August 31 + six months = February 28).
  const anniversary = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 6, 1));
  const lastDay = new Date(Date.UTC(anniversary.getUTCFullYear(), anniversary.getUTCMonth() + 1, 0)).getUTCDate();
  anniversary.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return asOf > anniversary.toISOString().slice(0, 10) ? "Confirmed" : "Not yet confirmed";
}

export interface ExportLeave {
  employeeId: string;
  status: string;
  startDate: string;
  endDate: string;
  type?: string;
}

export function leavePayStatus(employee: ExportEmployee, leave: ExportLeave, date: string): "Paid leave" | "Unpaid leave" {
  const type = leave.type?.trim().toLowerCase();
  if (type === "unpaid") return "Unpaid leave";
  if (type === "ante-natal") return "Paid leave";
  return confirmationStatus(employee, date) === "Confirmed" ? "Paid leave" : "Unpaid leave";
}

export interface ExportSuspension {
  id?: string;
  employeeId: string;
  startDate: string;
  endDate: string;
}

export interface ExportPublicHoliday {
  id?: string;
  date: string;
  name: string;
}

export function isSuspendedOnDate(employeeId: string, suspensions: ExportSuspension[], date: string): boolean {
  return suspensions.some(
    (s) => s.employeeId === employeeId && s.startDate <= date && date <= s.endDate
  );
}

export function isPublicHoliday(holidays: ExportPublicHoliday[], date: string): boolean {
  return holidays.some((h) => h.date === date);
}

/** Count each approved weekday once; the end date is the resumption date. */
export function approvedLeavePayStatus(employee: ExportEmployee, leaves: ExportLeave[], date: string) {
  const matches = leaves.filter(leave => leave.employeeId === employee.id && leave.status.toLowerCase() === "approved" && leave.startDate <= date && date < leave.endDate);
  if (!matches.length) return null;
  // Explicit unpaid leave wins if conflicting approvals overlap.
  return matches.some(leave => leavePayStatus(employee, leave, date) === "Unpaid leave") ? "Unpaid leave" : "Paid leave";
}
