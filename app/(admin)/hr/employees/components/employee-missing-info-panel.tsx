"use client";

import { useMemo, useState } from "react";
import type { Employee } from "@/lib/api/employees";
import type { RoleOption } from "@/types/user-types";
import {
  getStaffProfileCompleteness,
  HR_PROFILE_CHECK_DEFINITIONS,
  isProfileCompletenessExempt,
  type ProfileCheckKey,
  type StaffProfileCompleteness,
} from "@/lib/utils/staff-profile-completeness";
import { toProxiedImageUrl } from "@/lib/utils/image-url";
import { getInitials } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableExportButton } from "@/components/ui/table-export-button";
import { EditUserDialog } from "./edit-user-dialog";
import { EmployeeDetailsSheet } from "./employee-details-sheet";
import {
  AlertTriangle,
  CameraOff,
  CheckCircle2,
  Edit,
  Eye,
  FileWarning,
  IdCard,
  Phone,
  PhoneCall,
  Receipt,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";

interface EmployeeMissingInfoPanelProps {
  employees: Employee[];
  departments: string[];
  roleOptions: RoleOption[];
  departmentsForEditor: string[];
  roleToDepartment: Record<string, string>;
}

interface EvaluatedEmployee {
  employee: Employee;
  completeness: StaffProfileCompleteness;
}

const CHECK_ICONS: Record<
  ProfileCheckKey,
  React.ComponentType<{ className?: string }>
> = {
  image_url: CameraOff,
  staff_id: IdCard,
  phone: Phone,
  mobile_phone: PhoneCall,
  tax_id: Receipt,
  mentor: UserPlus,
};

export function EmployeeMissingInfoPanel({
  employees,
  departments,
  roleOptions,
  departmentsForEditor,
  roleToDepartment,
}: EmployeeMissingInfoPanelProps) {
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [issueFilter, setIssueFilter] = useState<ProfileCheckKey | "all">(
    "all",
  );
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);

  const scopedEmployees = useMemo(
    () =>
      employees.filter(
        (emp) =>
          !isProfileCompletenessExempt(emp) &&
          (includeInactive ? true : emp.status === "Active"),
      ),
    [employees, includeInactive],
  );

  const evaluated = useMemo<EvaluatedEmployee[]>(
    () =>
      scopedEmployees.map((employee) => ({
        employee,
        completeness: getStaffProfileCompleteness(employee, {
          includeMentor: true,
        }),
      })),
    [scopedEmployees],
  );

  const incompleteEmployees = useMemo(
    () =>
      evaluated
        .filter((item) => item.completeness.issueCount > 0)
        .sort((a, b) => {
          // Most missing items first, then alphabetical by name
          const diff =
            b.completeness.issueCount - a.completeness.issueCount;
          if (diff !== 0) return diff;
          return `${a.employee.firstName} ${a.employee.lastName}`.localeCompare(
            `${b.employee.firstName} ${b.employee.lastName}`,
          );
        }),
    [evaluated],
  );

  const issueBreakdown = useMemo(() => {
    const counts: Record<ProfileCheckKey, number> = {
      image_url: 0,
      staff_id: 0,
      phone: 0,
      mobile_phone: 0,
      tax_id: 0,
      mentor: 0,
    };

    for (const item of incompleteEmployees) {
      for (const issue of item.completeness.issues) {
        counts[issue.key] += 1;
      }
    }

    return counts;
  }, [incompleteEmployees]);

  const filteredIncomplete = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();

    return incompleteEmployees.filter(({ employee, completeness }) => {
      if (departmentFilter !== "all" && employee.department !== departmentFilter) {
        return false;
      }

      if (
        issueFilter !== "all" &&
        completeness.checksByKey[issueFilter].ok
      ) {
        return false;
      }

      if (query) {
        const fullName =
          `${employee.firstName} ${employee.lastName}`.toLocaleLowerCase();
        const email = (employee.email || "").toLocaleLowerCase();
        const staffId = (employee.staff_id || "").toLocaleLowerCase();
        if (
          !fullName.includes(query) &&
          !email.includes(query) &&
          !staffId.includes(query)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [incompleteEmployees, departmentFilter, issueFilter, search]);

  const totalScoped = evaluated.length;
  const completeCount = totalScoped - incompleteEmployees.length;
  const overallCompletionPercent =
    totalScoped > 0 ? Math.round((completeCount / totalScoped) * 100) : 100;

  const exportColumns = [
    {
      header: "Name",
      key: (item: EvaluatedEmployee) =>
        `${item.employee.firstName} ${item.employee.lastName}`.trim(),
    },
    {
      header: "Email",
      key: (item: EvaluatedEmployee) => item.employee.email || "",
    },
    {
      header: "Department",
      key: (item: EvaluatedEmployee) => item.employee.department || "",
    },
    {
      header: "Status",
      key: (item: EvaluatedEmployee) => item.employee.status,
    },
    {
      header: "Current Staff ID",
      key: (item: EvaluatedEmployee) => item.employee.staff_id || "Missing",
    },
    {
      header: "Issues Count",
      key: (item: EvaluatedEmployee) => String(item.completeness.issueCount),
    },
    {
      header: "Missing / Invalid Items",
      key: (item: EvaluatedEmployee) =>
        item.completeness.issues.map((i) => i.detail).join("; "),
    },
  ];

  const hasActiveFilters =
    search.trim().length > 0 ||
    departmentFilter !== "all" ||
    issueFilter !== "all";

  return (
    <div className="space-y-4">
      {/* At-a-glance Summary & Clickable Breakdown */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-xl border bg-card p-4 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Profile Compliance
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {incompleteEmployees.length}
                </span>
                <span className="text-sm text-muted-foreground">
                  of {totalScoped} {includeInactive ? "staff" : "active staff"}{" "}
                  need attention
                </span>
              </div>
            </div>
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                incompleteEmployees.length === 0
                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/12 text-amber-600 dark:text-amber-400",
              )}
            >
              {incompleteEmployees.length === 0 ? (
                <Sparkles className="h-4 w-4" />
              ) : (
                <FileWarning className="h-4 w-4" />
              )}
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                Complete profiles ({completeCount}/{totalScoped})
              </span>
              <span className="font-semibold tabular-nums">
                {overallCompletionPercent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  overallCompletionPercent === 100
                    ? "bg-emerald-500"
                    : overallCompletionPercent >= 75
                      ? "bg-amber-500"
                      : "bg-red-500",
                )}
                style={{ width: `${overallCompletionPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6 lg:col-span-8">
          {HR_PROFILE_CHECK_DEFINITIONS.map((def) => {
            const Icon = CHECK_ICONS[def.key];
            const count = issueBreakdown[def.key];
            const isSelected = issueFilter === def.key;

            return (
              <button
                key={def.key}
                type="button"
                onClick={() =>
                  setIssueFilter((prev) =>
                    prev === def.key ? "all" : def.key,
                  )
                }
                aria-pressed={isSelected}
                className={cn(
                  "flex flex-col justify-between rounded-xl border bg-card p-3 text-left transition-all hover:border-primary/40 hover:bg-accent/40 cursor-pointer",
                  isSelected &&
                    "border-amber-500 bg-amber-500/8 ring-1 ring-amber-500/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {def.shortLabel}
                  </span>
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      count > 0
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-emerald-600 dark:text-emerald-400",
                    )}
                  />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-xl font-bold tabular-nums">{count}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {def.key === "staff_id" ? "missing/bad" : "missing"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search incomplete profiles"
              placeholder="Search name, email, or Staff ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9"
            />
          </div>

          <Select
            value={departmentFilter}
            onValueChange={setDepartmentFilter}
          >
            <SelectTrigger className="h-9 w-[170px]">
              <SelectValue placeholder="All departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {departments.map((dept) => (
                <SelectItem key={dept} value={dept}>
                  {dept}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={issueFilter}
            onValueChange={(value) =>
              setIssueFilter(value as ProfileCheckKey | "all")
            }
          >
            <SelectTrigger className="h-9 w-[180px]">
              <SelectValue placeholder="All issues" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All missing / invalid</SelectItem>
              {HR_PROFILE_CHECK_DEFINITIONS.map((def) => (
                <SelectItem key={def.key} value={def.key}>
                  {def.label} ({issueBreakdown[def.key]})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setDepartmentFilter("all");
                setIssueFilter("all");
              }}
              className="h-9 px-2.5 text-muted-foreground"
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch
              id="include-inactive-missing"
              checked={includeInactive}
              onCheckedChange={setIncludeInactive}
            />
            <Label
              htmlFor="include-inactive-missing"
              className="cursor-pointer text-xs text-muted-foreground"
            >
              Include inactive
            </Label>
          </div>

          {filteredIncomplete.length > 0 && (
            <TableExportButton
              data={filteredIncomplete}
              columns={exportColumns}
              filename={`Incomplete_Staff_Profiles_${new Date().toISOString().split("T")[0]}.csv`}
            />
          )}
        </div>
      </div>

      {/* Scannable Matrix Table */}
      {filteredIncomplete.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-semibold">
            {incompleteEmployees.length === 0
              ? "All staff profiles are complete"
              : "No staff match your current filters"}
          </h3>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {incompleteEmployees.length === 0
              ? "Every staff member in this view has a profile photo, valid ASP0123 Staff ID, work & personal phone numbers, and a Tax ID."
              : "Try clearing your search or selecting a different department or issue filter."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="min-w-[230px]">Staff Member</TableHead>
                <TableHead className="min-w-[130px]">Current Staff ID</TableHead>
                {HR_PROFILE_CHECK_DEFINITIONS.map((def) => (
                  <TableHead
                    key={def.key}
                    className="text-center whitespace-nowrap"
                  >
                    {def.shortLabel}
                  </TableHead>
                ))}
                <TableHead className="text-center">Issues</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredIncomplete.map(({ employee, completeness }) => {
                const fullName =
                  `${employee.firstName} ${employee.lastName}`.trim() ||
                  employee.email;
                const staffIdCheck = completeness.checksByKey.staff_id;
                const photoMissing = !completeness.checksByKey.image_url.ok;

                return (
                  <TableRow key={employee.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar
                          className={cn(
                            "h-9 w-9 rounded-lg",
                            photoMissing &&
                              "ring-2 ring-amber-500/50 ring-offset-1 ring-offset-background",
                          )}
                        >
                          <AvatarImage
                            src={toProxiedImageUrl(employee.image_url)}
                            alt={fullName}
                            className="object-cover object-top"
                          />
                          <AvatarFallback className="rounded-lg text-xs">
                            {getInitials(fullName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-medium">
                              {fullName}
                            </span>
                            {employee.status === "Inactive" && (
                              <Badge
                                variant="secondary"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                Inactive
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {employee.department || "No department"} •{" "}
                            {employee.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      {employee.staff_id?.trim() ? (
                        <div className="flex flex-col gap-0.5">
                          <code
                            className={cn(
                              "w-fit rounded px-1.5 py-0.5 text-xs font-mono",
                              staffIdCheck.ok
                                ? "bg-muted text-foreground"
                                : "bg-amber-500/15 font-semibold text-amber-800 dark:text-amber-300",
                            )}
                          >
                            {employee.staff_id}
                          </code>
                          {!staffIdCheck.ok && (
                            <span className="text-[11px] text-amber-700 dark:text-amber-400">
                              Needs ASP0123 format
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs italic text-amber-700 dark:text-amber-400">
                          Not set
                        </span>
                      )}
                    </TableCell>

                    {HR_PROFILE_CHECK_DEFINITIONS.map((def) => {
                      const check = completeness.checksByKey[def.key];
                      const isInvalidFormat =
                        check.issue?.reason === "invalid_format";

                      return (
                        <TableCell key={def.key} className="text-center">
                          {check.ok ? (
                            <span
                              title={`${def.label}: Complete`}
                              aria-label={`${def.label}: Complete`}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span
                              title={check.issue?.detail || `${def.label}: Missing`}
                              aria-label={check.issue?.detail || `${def.label}: Missing`}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                                isInvalidFormat
                                  ? "bg-orange-500/15 text-orange-800 dark:text-orange-300"
                                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                              )}
                            >
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              {isInvalidFormat ? "Format" : "Missing"}
                            </span>
                          )}
                        </TableCell>
                      );
                    })}

                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "tabular-nums",
                          completeness.issueCount >= 3
                            ? "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
                            : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {completeness.issueCount} / {completeness.totalChecks}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`View ${fullName}`}
                          onClick={() => setViewingEmployee(employee)}
                          className="h-8 w-8"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingEmployee(employee)}
                          className="h-8 gap-1.5 px-2.5"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Fix
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <EditUserDialog
        employee={editingEmployee}
        open={!!editingEmployee}
        onOpenChange={(open) => !open && setEditingEmployee(null)}
        roleOptions={roleOptions}
        departments={departmentsForEditor}
        roleToDepartment={roleToDepartment}
      />

      <EmployeeDetailsSheet
        employee={viewingEmployee}
        open={!!viewingEmployee}
        onOpenChange={(open) => !open && setViewingEmployee(null)}
      />
    </div>
  );
}
