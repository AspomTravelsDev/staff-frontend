"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Employee } from "@/lib/api/employees";
import { isProfileCompletenessExempt } from "@/lib/utils/staff-profile-completeness";
import { updateUserAction } from "../actions";
import { toProxiedImageUrl } from "@/lib/utils/image-url";
import { getInitials, cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface EmployeeMentorshipsPanelProps {
  employees: Employee[];
  departments: string[];
}

export function EmployeeMentorshipsPanel({
  employees,
  departments,
}: EmployeeMentorshipsPanelProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "unassigned" | "assigned" | "not_assigned"
  >("all");
  const [viewMode, setViewMode] = useState<"staff" | "mentors">("staff");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [optimisticMentors, setOptimisticMentors] = useState<
    Record<string, { mentorId: string | null; notApplicable: boolean }>
  >({});

  // Eligible mentors: any active non-department staff (including management)
  const mentorCandidates = useMemo(
    () =>
      employees
        .filter((emp) => emp.status === "Active")
        .sort((a, b) =>
          `${a.firstName} ${a.lastName}`.localeCompare(
            `${b.firstName} ${b.lastName}`,
          ),
        ),
    [employees],
  );

  const employeeById = useMemo(() => {
    const map = new Map<string, Employee>();
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  // Active non-exempt staff who are expected to have a mentor
  const scopedStaff = useMemo(
    () =>
      employees
        .filter(
          (emp) =>
            emp.status === "Active" && !isProfileCompletenessExempt(emp),
        )
        .map((emp) => {
          const override = optimisticMentors[emp.id];
          const mentorNotApplicable = override
            ? override.notApplicable
            : Boolean(emp.mentor_not_applicable);
          const mentorId = override
            ? override.mentorId
            : mentorNotApplicable
              ? null
              : emp.mentor_id ?? null;
          const mentor = mentorId ? employeeById.get(mentorId) ?? null : null;
          return {
            employee: emp,
            mentorId,
            mentor,
            mentorNotApplicable,
          };
        })
        .sort((a, b) => {
          // Truly unassigned first, then assigned, then Not Assigned (exempt)
          const rank = (item: { mentorId: string | null; mentorNotApplicable: boolean }) =>
            item.mentorNotApplicable ? 2 : item.mentorId ? 1 : 0;
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
          return `${a.employee.firstName} ${a.employee.lastName}`.localeCompare(
            `${b.employee.firstName} ${b.employee.lastName}`,
          );
        }),
    [employees, employeeById, optimisticMentors],
  );

  const assignedCount = useMemo(
    () => scopedStaff.filter((s) => Boolean(s.mentorId)).length,
    [scopedStaff],
  );
  const notAssignedCount = useMemo(
    () => scopedStaff.filter((s) => s.mentorNotApplicable).length,
    [scopedStaff],
  );
  const unassignedCount = scopedStaff.length - assignedCount - notAssignedCount;
  const eligibleCount = scopedStaff.length - notAssignedCount;
  const coveragePercent =
    eligibleCount > 0
      ? Math.round((assignedCount / eligibleCount) * 100)
      : 100;

  // Group mentees by mentor (across all active staff, including management mentors)
  const mentorGroups = useMemo(() => {
    const groups = new Map<
      string,
      { mentor: Employee; mentees: Employee[] }
    >();

    for (const emp of employees) {
      if (emp.status !== "Active") continue;
      const override = optimisticMentors[emp.id];
      const effectiveMentorId = override
        ? override.mentorId
        : emp.mentor_not_applicable
          ? null
          : emp.mentor_id ?? null;
      if (!effectiveMentorId) continue;

      const mentor = employeeById.get(effectiveMentorId);
      if (!mentor) continue;

      const existing = groups.get(mentor.id);
      if (existing) {
        existing.mentees.push(emp);
      } else {
        groups.set(mentor.id, { mentor, mentees: [emp] });
      }
    }

    return Array.from(groups.values()).sort(
      (a, b) => b.mentees.length - a.mentees.length,
    );
  }, [employees, employeeById, optimisticMentors]);

  const filteredStaff = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();

    return scopedStaff.filter(({ employee, mentorId, mentor, mentorNotApplicable }) => {
      if (
        departmentFilter !== "all" &&
        employee.department !== departmentFilter
      ) {
        return false;
      }

      if (statusFilter === "unassigned" && (mentorId || mentorNotApplicable)) return false;
      if (statusFilter === "assigned" && !mentorId) return false;
      if (statusFilter === "not_assigned" && !mentorNotApplicable) return false;

      if (query) {
        const fullName =
          `${employee.firstName} ${employee.lastName}`.toLocaleLowerCase();
        const mentorName = mentor
          ? `${mentor.firstName} ${mentor.lastName}`.toLocaleLowerCase()
          : "";
        const staffId = (employee.staff_id || "").toLocaleLowerCase();
        if (
          !fullName.includes(query) &&
          !mentorName.includes(query) &&
          !staffId.includes(query)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [scopedStaff, departmentFilter, statusFilter, search]);

  const filteredMentorGroups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();

    return mentorGroups.filter(({ mentor, mentees }) => {
      if (
        departmentFilter !== "all" &&
        mentor.department !== departmentFilter &&
        !mentees.some((m) => m.department === departmentFilter)
      ) {
        return false;
      }

      if (query) {
        const mentorName =
          `${mentor.firstName} ${mentor.lastName}`.toLocaleLowerCase();
        const matchesMentee = mentees.some((m) =>
          `${m.firstName} ${m.lastName}`.toLocaleLowerCase().includes(query),
        );
        if (!mentorName.includes(query) && !matchesMentee) {
          return false;
        }
      }

      return true;
    });
  }, [mentorGroups, departmentFilter, search]);

  const handleAssignMentor = async (
    employeeId: string,
    selection: string,
  ) => {
    const existingEmployee = employeeById.get(employeeId);
    const previous = optimisticMentors[employeeId] ?? {
      mentorId: existingEmployee?.mentor_id ?? null,
      notApplicable: Boolean(existingEmployee?.mentor_not_applicable),
    };

    const next =
      selection === "not_assigned"
        ? { mentorId: null, notApplicable: true }
        : selection === "none"
          ? { mentorId: null, notApplicable: false }
          : { mentorId: selection, notApplicable: false };

    setSavingId(employeeId);
    setOptimisticMentors((prev) => ({ ...prev, [employeeId]: next }));

    try {
      const result = await updateUserAction(employeeId, {
        mentor_id: next.mentorId,
        mentor_not_applicable: next.notApplicable,
      });

      if (!result.success) {
        setOptimisticMentors((prev) => ({ ...prev, [employeeId]: previous }));
        toast.error(result.error || "Failed to update mentor");
        return;
      }

      toast.success(
        next.notApplicable
          ? "Mentor set to Not Assigned"
          : next.mentorId
            ? "Mentor assigned successfully"
            : "Mentor removed",
      );
      router.refresh();
    } catch {
      setOptimisticMentors((prev) => ({ ...prev, [employeeId]: previous }));
      toast.error("Failed to update mentor");
    } finally {
      setSavingId(null);
    }
  };

  const exportColumns = [
    {
      header: "Staff Name",
      key: (item: (typeof scopedStaff)[number]) =>
        `${item.employee.firstName} ${item.employee.lastName}`.trim(),
    },
    {
      header: "Staff ID",
      key: (item: (typeof scopedStaff)[number]) => item.employee.staff_id || "",
    },
    {
      header: "Department",
      key: (item: (typeof scopedStaff)[number]) =>
        item.employee.department || "",
    },
    {
      header: "Mentor",
      key: (item: (typeof scopedStaff)[number]) =>
        item.mentor
          ? `${item.mentor.firstName} ${item.mentor.lastName}`.trim()
          : item.mentorNotApplicable
            ? "Not Assigned"
            : "No mentor assigned",
    },
    {
      header: "Mentor Staff ID",
      key: (item: (typeof scopedStaff)[number]) => item.mentor?.staff_id || "",
    },
  ];

  const hasActiveFilters =
    search.trim().length > 0 ||
    departmentFilter !== "all" ||
    statusFilter !== "all";

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Mentorship Coverage
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {assignedCount}
                </span>
                <span className="text-sm text-muted-foreground">
                  of {eligibleCount} staff have a mentor
                </span>
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Coverage</span>
              <span className="font-semibold tabular-nums">
                {coveragePercent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${coveragePercent}%` }}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewMode("staff");
            setStatusFilter((prev) =>
              prev === "unassigned" ? "all" : "unassigned",
            );
          }}
          className={cn(
            "flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all hover:border-amber-500/50 cursor-pointer",
            unassignedCount > 0 && "border-amber-500/35 bg-amber-500/5",
            statusFilter === "unassigned" &&
              viewMode === "staff" &&
              "ring-1 ring-amber-500/50",
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Staff Without Mentor
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {unassignedCount}
                </span>
                <span className="text-sm text-muted-foreground">
                  {unassignedCount === 0
                    ? "all staff assigned"
                    : "need mentor assignment"}
                </span>
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {statusFilter === "unassigned" && viewMode === "staff"
              ? "Showing unassigned staff (click to show all)"
              : "Click to filter to staff without a mentor"}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setViewMode((prev) => (prev === "mentors" ? "staff" : "mentors"))
          }
          className={cn(
            "flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/40 cursor-pointer",
            viewMode === "mentors" && "border-primary ring-1 ring-primary/30",
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Active Mentors
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {mentorGroups.length}
                </span>
                <span className="text-sm text-muted-foreground">
                  mentoring {assignedCount}{" "}
                  {assignedCount === 1 ? "staff" : "staff"}
                </span>
              </div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/12 text-blue-600 dark:text-blue-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {viewMode === "mentors"
              ? "Viewing Mentor → Mentees directory (click to switch)"
              : "Click to view grouped by mentor"}
          </p>
        </button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search staff or mentors"
              placeholder="Search staff, mentor, or Staff ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9"
            />
          </div>

          <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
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

          {viewMode === "staff" && (
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(
                  value as "all" | "unassigned" | "assigned" | "not_assigned",
                )
              }
            >
              <SelectTrigger className="h-9 w-[185px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All staff ({scopedStaff.length})</SelectItem>
                <SelectItem value="unassigned">
                  No mentor ({unassignedCount})
                </SelectItem>
                <SelectItem value="assigned">
                  Has mentor ({assignedCount})
                </SelectItem>
                <SelectItem value="not_assigned">
                  Not Assigned ({notAssignedCount})
                </SelectItem>
              </SelectContent>
            </Select>
          )}

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setDepartmentFilter("all");
                setStatusFilter("all");
              }}
              className="h-9 px-2.5 text-muted-foreground"
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center rounded-lg bg-muted p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "staff" ? "default" : "ghost"}
              onClick={() => setViewMode("staff")}
              className="h-7 px-2.5 text-xs"
            >
              Staff List
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "mentors" ? "default" : "ghost"}
              onClick={() => setViewMode("mentors")}
              className="h-7 px-2.5 text-xs"
            >
              By Mentor ({mentorGroups.length})
            </Button>
          </div>

          {filteredStaff.length > 0 && (
            <TableExportButton
              data={filteredStaff}
              columns={exportColumns}
              filename={`Staff_Mentorships_${new Date().toISOString().split("T")[0]}.csv`}
            />
          )}
        </div>
      </div>

      {/* Content */}
      {viewMode === "staff" ? (
        filteredStaff.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <h3 className="mt-3 text-base font-semibold">No matching staff</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="min-w-[230px]">Staff Member</TableHead>
                  <TableHead className="min-w-[140px]">Department</TableHead>
                  <TableHead className="min-w-[180px]">Status</TableHead>
                  <TableHead className="min-w-[260px]">Assign Mentor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStaff.map(({ employee, mentorId, mentor, mentorNotApplicable }) => {
                  const fullName =
                    `${employee.firstName} ${employee.lastName}`.trim() ||
                    employee.email;
                  const isSaving = savingId === employee.id;

                  return (
                    <TableRow key={employee.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 rounded-lg">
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
                            <p className="truncate font-medium">{fullName}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {employee.staff_id || "No Staff ID"} •{" "}
                              {employee.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="text-sm text-muted-foreground">
                        {employee.department || "Unassigned"}
                      </TableCell>

                      <TableCell>
                        {mentor ? (
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Assigned
                            </Badge>
                            <span className="truncate text-xs text-muted-foreground">
                              {mentor.firstName} {mentor.lastName}
                            </span>
                          </div>
                        ) : mentorNotApplicable ? (
                          <Badge
                            variant="outline"
                            className="border-muted-foreground/30 bg-muted/50 text-muted-foreground"
                          >
                            Not Assigned
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            No mentor
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Select
                            value={
                              mentorNotApplicable
                                ? "not_assigned"
                                : (mentorId ?? "none")
                            }
                            disabled={isSaving}
                            onValueChange={(value) =>
                              handleAssignMentor(employee.id, value)
                            }
                          >
                            <SelectTrigger className="h-9 w-full max-w-[260px]">
                              <SelectValue placeholder="Select a mentor…" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">
                                Unassigned (needs mentor)
                              </SelectItem>
                              <SelectItem value="not_assigned">
                                Not Assigned (not required)
                              </SelectItem>
                              {mentorCandidates
                                .filter((c) => c.id !== employee.id)
                                .map((candidate) => {
                                  const candidateName =
                                    `${candidate.firstName} ${candidate.lastName}`.trim() ||
                                    candidate.email;
                                  return (
                                    <SelectItem
                                      key={candidate.id}
                                      value={candidate.id}
                                    >
                                      {candidateName}
                                      {candidate.department
                                        ? ` (${candidate.department})`
                                        : ""}
                                    </SelectItem>
                                  );
                                })}
                            </SelectContent>
                          </Select>
                          {isSaving && (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )
      ) : filteredMentorGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-12 text-center">
          <UserPlus className="h-8 w-8 text-muted-foreground/60" />
          <h3 className="mt-3 text-base font-semibold">
            No mentors assigned yet
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Switch to Staff List to assign mentors to staff members.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredMentorGroups.map(({ mentor, mentees }) => {
            const mentorName =
              `${mentor.firstName} ${mentor.lastName}`.trim() || mentor.email;

            return (
              <div
                key={mentor.id}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4"
              >
                <div className="flex items-center justify-between gap-3 border-b pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10 rounded-lg">
                      <AvatarImage
                        src={toProxiedImageUrl(mentor.image_url)}
                        alt={mentorName}
                        className="object-cover object-top"
                      />
                      <AvatarFallback className="rounded-lg text-xs">
                        {getInitials(mentorName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{mentorName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {mentor.department || "Staff"} •{" "}
                        {mentor.staff_id || mentor.email}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="shrink-0 tabular-nums">
                    {mentees.length}{" "}
                    {mentees.length === 1 ? "mentee" : "mentees"}
                  </Badge>
                </div>

                <div className="space-y-2">
                  {mentees.map((mentee) => {
                    const menteeName =
                      `${mentee.firstName} ${mentee.lastName}`.trim() ||
                      mentee.email;
                    const isSaving = savingId === mentee.id;

                    return (
                      <div
                        key={mentee.id}
                        className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-7 w-7 rounded-lg">
                            <AvatarImage
                              src={toProxiedImageUrl(mentee.image_url)}
                              alt={menteeName}
                              className="object-cover object-top"
                            />
                            <AvatarFallback className="rounded-lg text-[10px]">
                              {getInitials(menteeName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {menteeName}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {mentee.department || "No department"}
                              {mentee.staff_id ? ` • ${mentee.staff_id}` : ""}
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSaving}
                          onClick={() => handleAssignMentor(mentee.id, "none")}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            "Unassign"
                          )}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
