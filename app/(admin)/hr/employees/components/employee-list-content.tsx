"use client";

import { EmployeeStatsCards } from "./employee-stats";
import { EmployeeTable } from "./employee-table";
import { EmployeeFilters, FilterValues } from "./employee-filters";
import { EmployeeMissingInfoPanel } from "./employee-missing-info-panel";
import { EmployeeMentorshipsPanel } from "./employee-mentorships-panel";
import { useState, useMemo } from "react";
import type { Employee, EmployeeStats } from "@/lib/api/employees";
import { TableExportButton } from "@/components/ui/table-export-button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, UserPlus, Users } from "lucide-react";
import { formatLagosDate } from "@/lib/utils/attendance";
import { formatEmployeeDuration } from "@/lib/utils/employee-duration";
import {
  getStaffProfileCompleteness,
  isProfileCompletenessExempt,
} from "@/lib/utils/staff-profile-completeness";
import {
  type RoleOption,
  USER_EXIT_TYPE_LABELS,
  type UserExitType,
} from "@/types/user-types";

interface EmployeeListContentProps {
  blacklist?: boolean;
  employees: Employee[];
  stats: EmployeeStats;
  headcountAsOf: string;
  roleOptions: RoleOption[];
  departmentsForEditor: string[];
  roleToDepartment: Record<string, string>;
}

export function EmployeeListContent({
  employees,
  stats,
  headcountAsOf,
  roleOptions,
  departmentsForEditor,
  roleToDepartment,
  blacklist = false,
}: EmployeeListContentProps) {
  const [activeTab, setActiveTab] = useState<
    "all" | "missing-info" | "mentorships"
  >("all");
  const [filters, setFilters] = useState<FilterValues>({
    status: "all",
    exit_type: "all",
    department: "all",
    contract_type: "all",
    search: "",
    sortBy: "name",
    sortOrder: "asc",
    joined_this_month: false,
  });

  const activeIncompleteCount = useMemo(
    () =>
      employees.filter(
        (employee) =>
          employee.status === "Active" &&
          getStaffProfileCompleteness(employee, { includeMentor: true })
            .issueCount > 0,
      ).length,
    [employees],
  );

  const activeWithoutMentorCount = useMemo(
    () =>
      employees.filter(
        (employee) =>
          employee.status === "Active" &&
          !isProfileCompletenessExempt(employee) &&
          !employee.mentor_not_applicable &&
          !employee.mentor_id?.trim(),
      ).length,
    [employees],
  );

  // Extract unique departments
  const departments = useMemo(() => {
    const depts = new Set(
      employees
        .map((e) => e.department)
        .filter((dept): dept is string => !!dept && dept.trim() !== ""),
    );
    return Array.from(depts).sort();
  }, [employees]);

  // Client-side filtering and sorting (instant, no API calls)
  const filteredAndSortedEmployees = useMemo(() => {
    let result = [...employees];

    if (filters.search?.trim()) {
      const search = filters.search.trim().toLocaleLowerCase();
      result = result.filter((employee) => `${employee.firstName} ${employee.lastName}`.toLocaleLowerCase().includes(search));
    }

    if (filters.contract_type === "none") {
      result = result.filter((employee) => !employee.contract_type);
    } else if (filters.contract_type && filters.contract_type !== "all") {
      result = result.filter((employee) => employee.contract_type === filters.contract_type);
    }

    // Apply status filter
    if (filters.status !== "all") {
      result = result.filter((e) => e.status === filters.status);
    }

    if (filters.joined_this_month) {
      const now = new Date(headcountAsOf);
      result = result.filter((employee) => {
        if (!employee.joinDate) return false;
        const joined = new Date(employee.joinDate);
        return joined.getFullYear() === now.getFullYear() && joined.getMonth() === now.getMonth();
      });
    }

    // Apply exit_type filter (when status is Inactive)
    if (
      filters.status === "Inactive" &&
      filters.exit_type &&
      filters.exit_type !== "all"
    ) {
      result = result.filter((e) => e.exit_type === filters.exit_type);
    }

    // Apply department filter
    if (filters.department !== "all") {
      result = result.filter((e) => e.department === filters.department);
    }

    // Apply sorting
    const sortBy = filters.sortBy || "name";
    const sortOrder = filters.sortOrder || "asc";

    result.sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case "staff_id":
          comparison = a.staff_id.localeCompare(b.staff_id);
          break;
        case "date_joined":
          const dateA = a.joinDate ? new Date(a.joinDate).getTime() : 0;
          const dateB = b.joinDate ? new Date(b.joinDate).getTime() : 0;
          comparison = dateA - dateB;
          break;
        case "name":
        default:
          comparison = a.firstName.localeCompare(b.firstName);
          break;
      }

      return sortOrder === "desc" ? -comparison : comparison;
    });

    return result;
  }, [employees, filters, headcountAsOf]);

  const activeStatFilter = filters.joined_this_month
    ? "new-joiners"
    : filters.status === "Active"
      ? "active"
      : filters.status === "Inactive"
        ? "inactive"
        : "all";

  const selectStatFilter = (filter: "active" | "inactive" | "new-joiners") => {
    setFilters((current) => ({
      ...current,
      status: filter === "active" ? "Active" : filter === "inactive" ? "Inactive" : "all",
      joined_this_month: filter === "new-joiners",
      exit_type: "all",
    }));
  };

  const exportColumns = [
    ...(blacklist ? [
      { header: "Blacklist Reason", key: (emp: Employee) => emp.blacklist_reason || "" },
      { header: "Blacklisted On", key: (emp: Employee) => emp.blacklisted_at ? formatLagosDate(emp.blacklisted_at) : "" },
    ] : []),
    { header: "Staff ID", key: (emp: Employee) => emp.staff_id || "" },
    { header: "Tax ID", key: (emp: Employee) => emp.tax_id || "" },
    { header: "First Name", key: (emp: Employee) => emp.firstName || "" },
    { header: "Last Name", key: (emp: Employee) => emp.lastName || "" },
    { header: "Email", key: (emp: Employee) => emp.email || "" },
    { header: "Phone", key: (emp: Employee) => emp.phone || "" },
    { header: "Department", key: (emp: Employee) => emp.department || "" },
    { header: "Role", key: (emp: Employee) => emp.role || "" },
    { header: "Contract Type", key: (emp: Employee) => emp.contract_type || "-" },
    { header: "Contract Start", key: (emp: Employee) => emp.contract_start_date || "-" },
    { header: "Contract End", key: (emp: Employee) => emp.contract_end_date || "-" },
    {
      header: "Date Joined",
      key: (emp: Employee) =>
        emp.joinDate ? formatLagosDate(emp.joinDate) : "-",
    },
    {
      header: "Staff Duration",
      key: (emp: Employee) =>
        formatEmployeeDuration(emp.joinDate, emp.status, emp.exit_date),
    },
    { header: "Status", key: (emp: Employee) => emp.status || "" },
    {
      header: "Separation Type",
      key: (emp: Employee) =>
        emp.exit_type
          ? USER_EXIT_TYPE_LABELS[emp.exit_type as UserExitType] ||
            emp.exit_type
          : "-",
    },
    {
      header: "Separation Date",
      key: (emp: Employee) =>
        emp.exit_date ? formatLagosDate(emp.exit_date) : "-",
    },
    {
      header: "Separation Reason",
      key: (emp: Employee) => emp.exit_reason || "-",
    },
  ];

  if (blacklist) {
    return (
      <>
        <EmployeeFilters
          filters={filters}
          onFiltersChange={setFilters}
          departments={departments}
        >
          <div className="flex shrink-0 items-center">
            {filteredAndSortedEmployees.length > 0 && (
              <TableExportButton
                data={filteredAndSortedEmployees}
                columns={exportColumns}
                filename={`Staff_Blacklist_${new Date().toISOString().split("T")[0]}.csv`}
              />
            )}
          </div>
        </EmployeeFilters>

        <EmployeeTable
          blacklist={blacklist}
          employees={filteredAndSortedEmployees}
          roleOptions={roleOptions}
          departments={departmentsForEditor}
          roleToDepartment={roleToDepartment}
        />
      </>
    );
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) =>
        setActiveTab(value as "all" | "missing-info" | "mentorships")
      }
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="all" className="gap-2">
            <Users className="h-4 w-4" />
            All Employees
            <Badge variant="secondary" className="ml-0.5 tabular-nums">
              {employees.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="missing-info" className="gap-2">
            <AlertTriangle
              className={
                activeIncompleteCount > 0
                  ? "h-4 w-4 text-amber-600 dark:text-amber-400"
                  : "h-4 w-4"
              }
            />
            Incomplete Profiles
            {activeIncompleteCount > 0 && (
              <Badge className="ml-0.5 bg-amber-500/15 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 tabular-nums">
                {activeIncompleteCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="mentorships" className="gap-2">
            <UserPlus
              className={
                activeWithoutMentorCount > 0
                  ? "h-4 w-4 text-amber-600 dark:text-amber-400"
                  : "h-4 w-4"
              }
            />
            Mentorships
            {activeWithoutMentorCount > 0 && (
              <Badge className="ml-0.5 bg-amber-500/15 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 tabular-nums">
                {activeWithoutMentorCount} unassigned
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {activeTab === "all" && activeIncompleteCount > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-amber-500/35 bg-amber-500/8 px-3 py-1.5 text-xs">
            <span className="text-amber-900 dark:text-amber-200">
              <strong className="font-semibold">{activeIncompleteCount}</strong>{" "}
              active {activeIncompleteCount === 1 ? "staff has" : "staff have"}{" "}
              missing or invalid profile info
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setActiveTab("missing-info")}
              className="h-7 border-amber-500/40 bg-background/80 px-2.5 text-xs"
            >
              Review
            </Button>
          </div>
        )}
      </div>

      <TabsContent value="all" className="space-y-4">
        {/* Stats Cards */}
        <EmployeeStatsCards
          stats={stats}
          employees={employees}
          asOf={headcountAsOf}
          onSelect={selectStatFilter}
          activeFilter={activeStatFilter}
        />

        {/* Filters and Actions */}
        <EmployeeFilters
          filters={filters}
          onFiltersChange={setFilters}
          departments={departments}
        >
          <div className="flex shrink-0 items-center">
            {filteredAndSortedEmployees.length > 0 && (
              <TableExportButton
                data={filteredAndSortedEmployees}
                columns={exportColumns}
                filename={`Employee_List_${new Date().toISOString().split("T")[0]}.csv`}
              />
            )}
          </div>
        </EmployeeFilters>

        {/* Employee Table - Instant updates, no loading */}
        <EmployeeTable
          blacklist={false}
          employees={filteredAndSortedEmployees}
          roleOptions={roleOptions}
          departments={departmentsForEditor}
          roleToDepartment={roleToDepartment}
        />
      </TabsContent>

      <TabsContent value="missing-info" className="space-y-4">
        <EmployeeMissingInfoPanel
          employees={employees}
          departments={departments}
          roleOptions={roleOptions}
          departmentsForEditor={departmentsForEditor}
          roleToDepartment={roleToDepartment}
        />
      </TabsContent>

      <TabsContent value="mentorships" className="space-y-4">
        <EmployeeMentorshipsPanel
          employees={employees}
          departments={departments}
        />
      </TabsContent>
    </Tabs>
  );
}
