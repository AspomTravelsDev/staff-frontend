"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import type { OnboardingApplication } from "@/lib/types/hr";
import {
  filterApplications,
  paginateApplications,
  type ApplicationSort,
} from "@/lib/utils/application-list";
import { formatLagosDate } from "@/lib/utils/attendance";
import { ApplicationActions } from "./application-actions";
import { ApplicationExportButton } from "./application-export-button";
import { EmploymentOutcomeBadge } from "./update-employment-status-dialog";
import { StatsCard } from "@/components/stats-card";

interface OnboardingStats {
  total: number;
  invited: number;
  inProgress: number;
  completed: number;
}

const statusLabels: Record<string, string> = {
  pending: "Pending",
  invited: "Invited",
  in_progress: "In progress",
  completed: "Completed",
};

const portalFilterLabels: Record<string, string> = {
  not_provisioned: "Email Pending",
  awaiting: "Awaiting Portal",
  accepted: "Portal Active",
  inactive: "Portal Inactive",
};

function renderPortalBadge(app: OnboardingApplication) {
  const status =
    app.portal_status?.status ||
    (app.corporate_email ? "not_invited" : "not_provisioned");

  switch (status) {
    case "accepted":
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
        >
          Portal Active
        </Badge>
      );
    case "inactive":
      return (
        <Badge
          variant="outline"
          className="border-rose-500/30 bg-rose-500/10 text-[11px] font-medium text-rose-700 dark:text-rose-300"
        >
          Portal Inactive
        </Badge>
      );
    case "pending":
      return (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/10 text-[11px] font-medium text-amber-800 dark:text-amber-300"
        >
          Invite Sent
        </Badge>
      );
    case "expired":
      return (
        <Badge variant="destructive" className="text-[11px] font-medium">
          Invite Expired
        </Badge>
      );
    case "not_invited":
      return (
        <Badge variant="secondary" className="text-[11px] font-normal">
          Email Ready
        </Badge>
      );
    default:
      return (
        <span className="text-xs text-muted-foreground">Email Pending</span>
      );
  }
}

export function ApplicationsTable({
  applications,
  stats,
}: {
  applications: OnboardingApplication[];
  stats: OnboardingStats;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [position, setPosition] = useState("all");
  const [outcome, setOutcome] = useState("all");
  const [portalStatus, setPortalStatus] = useState("all");
  const [sort, setSort] = useState<ApplicationSort>("newest");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const positions = useMemo(
    () =>
      [
        ...new Set(
          applications.map((app) => app.position_title).filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [applications],
  );

  const outcomes = useMemo(
    () =>
      [
        ...new Set(
          applications
            .map((app) => app.employment_status)
            .filter((v): v is string => Boolean(v)),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [applications],
  );

  const filtered = useMemo(
    () =>
      filterApplications(applications, {
        search,
        status,
        position,
        outcome,
        portalStatus,
        sort,
      }),
    [applications, search, status, position, outcome, portalStatus, sort],
  );

  const result = paginateApplications(filtered, page, pageSize);
  const hasFilters =
    !!search ||
    status !== "all" ||
    position !== "all" ||
    outcome !== "all" ||
    portalStatus !== "all";

  const reset = () => {
    setSearch("");
    setStatus("all");
    setPosition("all");
    setOutcome("all");
    setPortalStatus("all");
    setPage(1);
  };

  const toggleSort = (pair: [ApplicationSort, ApplicationSort] | ApplicationSort) => {
    if (typeof pair === "string") {
      setSort(pair);
    } else {
      const [first, second] = pair;
      setSort((prev) => (prev === first ? second : first));
    }
    setPage(1);
  };

  const renderSortIcon = (
    ascKey: ApplicationSort,
    descKey?: ApplicationSort,
  ) => {
    if (sort === ascKey) return <ArrowUp className="ml-1 size-3.5" />;
    if (descKey && sort === descKey) {
      return <ArrowDown className="ml-1 size-3.5" />;
    }
    return <ArrowUpDown className="ml-1 size-3.5 text-muted-foreground/60" />;
  };

  const statusBadge = (app: OnboardingApplication) => (
    <div className="space-y-0.5">
      <Badge
        variant={
          app.status === "completed"
            ? "default"
            : app.status === "in_progress"
              ? "secondary"
              : "outline"
        }
      >
        {statusLabels[app.status] || app.status}
      </Badge>
      {app.status === "in_progress" && app.form_data?.currentStep ? (
        <p className="text-[11px] text-muted-foreground">
          Step {app.form_data.currentStep}
        </p>
      ) : app.status === "completed" && app.completed_at ? (
        <p className="text-[11px] text-muted-foreground">
          {formatLagosDate(app.completed_at)}
        </p>
      ) : null}
    </div>
  );

  return (
    <section className="space-y-3" aria-label="Onboarding applications">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          title="Total Applications"
          icon={Inbox}
          value={stats.total}
          description="All onboarding applications"
          onClick={reset}
          active={!hasFilters}
        />
        <StatsCard
          title="Invited"
          icon={Clock}
          value={stats.invited}
          description="Invited to complete onboarding"
          onClick={() => {
            setStatus("invited");
            setPage(1);
          }}
          active={status === "invited"}
        />
        <StatsCard
          title="In Progress"
          icon={Loader2}
          value={stats.inProgress}
          description="Currently completing onboarding"
          onClick={() => {
            setStatus("in_progress");
            setPage(1);
          }}
          active={status === "in_progress"}
        />
        <StatsCard
          title="Completed"
          icon={CheckCircle2}
          value={stats.completed}
          description="Completed applications"
          onClick={() => {
            setStatus("completed");
            setPage(1);
          }}
          active={status === "completed"}
        />
      </div>

      {/* Filters & Sort */}
      <div className="space-y-2.5 rounded-xl border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:min-w-60 sm:flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground"
            />
            <Input
              aria-label="Search applications"
              placeholder="Search name, email, phone, reference, or position…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="h-9 pl-9 pr-9"
            />
            {search && (
              <Button
                size="icon"
                variant="ghost"
                className="absolute right-0 top-0 size-9"
                aria-label="Clear search"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
              >
                <X className="size-4" />
              </Button>
            )}
          </div>

          <Select
            value={sort}
            onValueChange={(value) => {
              setSort(value as ApplicationSort);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Sort applications"
              className="h-9 w-full sm:w-48"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Invited: Newest first</SelectItem>
              <SelectItem value="oldest">Invited: Oldest first</SelectItem>
              <SelectItem value="contract_desc">
                Contract date: Latest
              </SelectItem>
              <SelectItem value="contract_asc">
                Contract date: Earliest
              </SelectItem>
              <SelectItem value="name_asc">Name: A–Z</SelectItem>
              <SelectItem value="name_desc">Name: Z–A</SelectItem>
              <SelectItem value="position">Position: A–Z</SelectItem>
            </SelectContent>
          </Select>

          {filtered.length > 0 && (
            <div title="Export all matching applications, across every page">
              <ApplicationExportButton applications={filtered} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-2.5">
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by status"
              className="h-9 w-full sm:w-36"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(statusLabels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={position}
            onValueChange={(value) => {
              setPosition(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by position"
              className="h-9 w-full sm:w-48"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All positions</SelectItem>
              {positions.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={outcome}
            onValueChange={(value) => {
              setOutcome(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by staff outcome"
              className="h-9 w-full sm:w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outcomes</SelectItem>
              <SelectItem value="unset">Pending outcome</SelectItem>
              {outcomes.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={portalStatus}
            onValueChange={(value) => {
              setPortalStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by portal status"
              className="h-9 w-full sm:w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All portal states</SelectItem>
              {Object.entries(portalFilterLabels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasFilters && (
            <Button size="sm" variant="ghost" onClick={reset} className="h-9">
              Clear filters
            </Button>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
        {filtered.length}{" "}
        {filtered.length === 1 ? "application" : "applications"}
        {hasFilters ? ` matching, out of ${applications.length}` : ""}
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-lg border py-10 text-center">
          <p className="text-sm font-medium">
            {applications.length === 0
              ? "No applications yet"
              : "No matching applications"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {applications.length === 0
              ? "Create an onboarding application to get started."
              : "Try a different search or clear the filters."}
          </p>
          {hasFilters ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={reset}
            >
              Clear filters
            </Button>
          ) : (
            <Button asChild size="sm" className="mt-3">
              <Link href="/hr/applications/new" prefetch={false}>
                Create Application
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-2 md:hidden">
            {result.rows.map((app) => {
              const contractDate =
                app.form_data?.employment_terms?.effective_date;
              const isIntern = app.form_data?.employment_terms?.is_intern;
              const phone = (
                app.form_data?.personalInfo as
                  | { phoneNumber?: string }
                  | undefined
              )?.phoneNumber;

              return (
                <div key={app.id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/hr/applications/${app.id}`}
                        prefetch={false}
                        className="break-words text-sm font-medium hover:underline"
                      >
                        {app.applicant_name || app.applicant_email.split("@")[0]}
                      </Link>
                      <p className="break-all text-xs text-muted-foreground">
                        {app.applicant_email}
                      </p>
                      {phone && (
                        <p className="text-xs text-muted-foreground">{phone}</p>
                      )}
                    </div>
                    {statusBadge(app)}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t pt-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Contract date</span>
                      <p className="font-medium">
                        {contractDate ? formatLagosDate(contractDate) : "Not set"}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Portal</span>
                      <div className="mt-0.5">{renderPortalBadge(app)}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t pt-2 text-xs">
                    <span className="text-muted-foreground">Staff outcome</span>
                    <EmploymentOutcomeBadge status={app.employment_status} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs text-muted-foreground">
                      <p className="break-words">
                        {app.position_title}
                        {isIntern ? " · Intern" : ""}
                      </p>
                      <p>Invited {formatLagosDate(app.invited_at)}</p>
                    </div>
                    <ApplicationActions
                      id={app.id}
                      step={app.form_data?.currentStep ?? 1}
                      employmentStatus={app.employment_status}
                      employmentStatusNote={app.employment_status_note}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort(["name_asc", "name_desc"])}
                      className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                    >
                      Applicant
                      {renderSortIcon("name_asc", "name_desc")}
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("position")}
                      className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                    >
                      Position
                      {renderSortIcon("position")}
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() =>
                        toggleSort(["contract_desc", "contract_asc"])
                      }
                      className="inline-flex items-center font-medium whitespace-nowrap hover:text-foreground cursor-pointer"
                    >
                      Contract Date
                      {renderSortIcon("contract_asc", "contract_desc")}
                    </button>
                  </TableHead>
                  <TableHead>Onboarding</TableHead>
                  <TableHead>Portal &amp; Email</TableHead>
                  <TableHead>Staff Outcome</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort(["newest", "oldest"])}
                      className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                    >
                      Invited
                      {renderSortIcon("oldest", "newest")}
                    </button>
                  </TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((app) => {
                  const contractDate =
                    app.form_data?.employment_terms?.effective_date;
                  const isIntern = app.form_data?.employment_terms?.is_intern;
                  const phone = (
                app.form_data?.personalInfo as
                  | { phoneNumber?: string }
                  | undefined
              )?.phoneNumber;

                  return (
                    <TableRow key={app.id}>
                      <TableCell className="min-w-48">
                        <Link
                          href={`/hr/applications/${app.id}`}
                          prefetch={false}
                          className="font-medium hover:underline"
                        >
                          {app.applicant_name ||
                            app.applicant_email.split("@")[0]}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {app.applicant_email}
                        </p>
                        {phone && (
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {phone}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="text-sm">{app.position_title}</span>
                          {isIntern && (
                            <div>
                              <Badge
                                variant="secondary"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                Intern
                              </Badge>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {contractDate ? (
                          <span className="tabular-nums">
                            {formatLagosDate(contractDate)}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Not set
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{statusBadge(app)}</TableCell>
                      <TableCell className="max-w-48">
                        <div className="space-y-1">
                          {renderPortalBadge(app)}
                          {app.corporate_email && (
                            <p
                              className="truncate font-mono text-[11px] text-muted-foreground"
                              title={app.corporate_email}
                            >
                              {app.corporate_email}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <EmploymentOutcomeBadge status={app.employment_status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm tabular-nums">
                        {formatLagosDate(app.invited_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <ApplicationActions
                          id={app.id}
                          step={app.form_data?.currentStep ?? 1}
                          employmentStatus={app.employment_status}
                          employmentStatusNote={app.employment_status_note}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          Showing {result.from}–{result.to} of {filtered.length}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value));
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Rows per page" className="h-8 w-18">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 25, 50].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="px-1 text-xs tabular-nums">
            Page {result.page} of {result.totalPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Previous page"
            disabled={result.page <= 1}
            onClick={() => setPage(result.page - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Next page"
            disabled={result.page >= result.totalPages}
            onClick={() => setPage(result.page + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}
