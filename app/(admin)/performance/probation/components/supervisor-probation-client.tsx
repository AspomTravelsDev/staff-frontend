"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Eye,
  RotateCcw,
  Search,
  UserMinus,
  XCircle,
} from "lucide-react";
import {
  PerformanceMetric,
  PerformancePageHeader,
} from "@/components/performance/performance-page-header";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ExitCase } from "@/lib/api/exit-cases";
import type { ProbationEvaluation, ProbationStage } from "@/lib/api/probation";
import { DepartmentClearanceSheet } from "./department-clearance-sheet";

const STAGE_OPTIONS: { value: "all" | ProbationStage; label: string }[] = [
  { value: "all", label: "All Stages" },
  { value: "1_month", label: "1-Month" },
  { value: "3_months", label: "3-Month" },
  { value: "6_months", label: "6-Month" },
  { value: "custom", label: "Custom" },
];

const HR_DECISION_LABELS: Record<
  NonNullable<ProbationEvaluation["hr_decision"]>,
  string
> = {
  pass: "Passed",
  extend: "Extended",
  fail: "Failed",
  cancel: "Cancelled",
};

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function formatEnumLabel(value?: string | null) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getInitials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isOverdueEvaluation(ev: ProbationEvaluation): boolean {
  const record = ev.probation_record;
  if (!record) return false;
  if (record.urgency === "overdue") return true;
  return record.days_remaining !== null && record.days_remaining < 0;
}

function isDueSoonEvaluation(ev: ProbationEvaluation): boolean {
  const record = ev.probation_record;
  if (!record || isOverdueEvaluation(ev)) return false;
  if (record.urgency === "due_soon") return true;
  return record.days_remaining !== null && record.days_remaining <= 7;
}

function getDueSortRank(ev: ProbationEvaluation): number {
  const days = ev.probation_record?.days_remaining;
  if (days !== null && days !== undefined) return days;
  if (ev.probation_record?.urgency === "overdue") return -1;
  if (ev.probation_record?.urgency === "due_soon") return 7;
  return Number.MAX_SAFE_INTEGER;
}

function renderDeadlineCue(ev: ProbationEvaluation) {
  if (ev.status !== "pending_supervisor") {
    if (!ev.supervisor_submitted_at) return null;
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        Submitted {formatDate(ev.supervisor_submitted_at)}
      </p>
    );
  }

  const record = ev.probation_record;
  if (!record) return null;
  const days = record.days_remaining;

  if (record.urgency === "overdue" || (days !== null && days < 0)) {
    const overdueDays = days !== null ? Math.abs(days) : null;
    return (
      <Badge variant="destructive" className="mt-1 font-medium">
        {overdueDays !== null ? `Overdue by ${overdueDays}d` : "Overdue"}
      </Badge>
    );
  }

  if (days === 0) {
    return (
      <Badge
        variant="secondary"
        className="mt-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Due today
      </Badge>
    );
  }

  if (days === 1) {
    return (
      <Badge
        variant="secondary"
        className="mt-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Due tomorrow
      </Badge>
    );
  }

  if (record.urgency === "due_soon" || (days !== null && days <= 7)) {
    return (
      <Badge
        variant="secondary"
        className="mt-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        {days !== null ? `Due in ${days}d` : "Due soon"}
      </Badge>
    );
  }

  if (days !== null) {
    return <p className="mt-1 text-xs text-muted-foreground">In {days} days</p>;
  }

  return null;
}

function renderExitDeadlineCue(exitCase: ExitCase) {
  if (exitCase.department_status !== "pending") {
    if (!exitCase.department_cleared_at) return null;
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        Updated {formatDate(exitCase.department_cleared_at)}
      </p>
    );
  }

  const parsed = new Date(
    exitCase.exit_date.includes("T") ? exitCase.exit_date : `${exitCase.exit_date}T00:00:00`,
  );
  if (Number.isNaN(parsed.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = differenceInCalendarDays(parsed, today);

  if (diff < 0) {
    return (
      <Badge variant="destructive" className="mt-1 font-medium">
        {Math.abs(diff)}d past exit
      </Badge>
    );
  }
  if (diff === 0) {
    return (
      <Badge
        variant="secondary"
        className="mt-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Exiting today
      </Badge>
    );
  }
  if (diff <= 7) {
    return (
      <Badge
        variant="secondary"
        className="mt-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        In {diff}d
      </Badge>
    );
  }
  return <p className="mt-1 text-xs text-muted-foreground">In {diff} days</p>;
}

function statusBadge(status: ProbationEvaluation["status"]) {
  if (status === "pending_supervisor") {
    return (
      <Badge
        variant="secondary"
        className="gap-1.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        <span className="size-1.5 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
        Awaiting Your Evaluation
      </Badge>
    );
  }
  if (status === "pending_hr") {
    return (
      <Badge className="gap-1.5 bg-blue-600 text-white hover:bg-blue-600">
        <span className="size-1.5 rounded-full bg-blue-100" aria-hidden="true" />
        Submitted to HR
      </Badge>
    );
  }
  return (
    <Badge className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-600">
      <span className="size-1.5 rounded-full bg-emerald-100" aria-hidden="true" />
      Completed
    </Badge>
  );
}

function departmentClearanceBadge(status: ExitCase["department_status"]) {
  if (status === "cleared") {
    return (
      <Badge className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-600">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Cleared
      </Badge>
    );
  }
  if (status === "declined") {
    return (
      <Badge variant="destructive" className="gap-1.5">
        <XCircle className="size-3" aria-hidden="true" />
        Declined
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className="gap-1.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
    >
      <span className="size-1.5 rounded-full bg-amber-600 dark:bg-amber-400" aria-hidden="true" />
      Awaiting Clearance
    </Badge>
  );
}

function renderScoreCell(ev: ProbationEvaluation) {
  if (ev.total_score === null) {
    return <span className="text-xs text-muted-foreground">Not scored</span>;
  }

  const pct = Math.max(0, Math.min(100, (ev.total_score / 50) * 100));

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold tabular-nums">{ev.total_score} / 50</span>
      </div>
      <div
        className="h-1.5 w-20 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      {ev.performance_band_label && (
        <p className="text-xs text-muted-foreground">{ev.performance_band_label}</p>
      )}
    </div>
  );
}

export function SupervisorProbationClient({
  initialEvaluations,
  initialExitCases = [],
  initialSection = "probation",
}: {
  initialEvaluations: ProbationEvaluation[];
  initialExitCases?: ExitCase[];
  initialSection?: "probation" | "exit";
}) {
  const router = useRouter();
  const [section, setSection] = useState<"probation" | "exit">(initialSection);
  const [probationTab, setProbationTab] = useState<"pending" | "submitted">("pending");
  const [exitTab, setExitTab] = useState<"pending" | "history">("pending");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | ProbationStage>("all");

  const [exitCases, setExitCases] = useState<ExitCase[]>(initialExitCases);
  const [selectedExitCase, setSelectedExitCase] = useState<ExitCase | null>(null);

  const {
    pendingEvaluations,
    submittedEvaluations,
    overdueCount,
    dueSoonCount,
    completedProbationCount,
  } = useMemo(() => {
    const pending = initialEvaluations
      .filter((e) => e.status === "pending_supervisor")
      .sort((a, b) => {
        const rankDiff = getDueSortRank(a) - getDueSortRank(b);
        if (rankDiff !== 0) return rankDiff;
        const aEnd = a.probation_record?.end_date ?? "";
        const bEnd = b.probation_record?.end_date ?? "";
        return aEnd.localeCompare(bEnd);
      });

    const submitted = initialEvaluations
      .filter((e) => e.status !== "pending_supervisor")
      .sort((a, b) => {
        const aTime = a.supervisor_submitted_at ?? a.updated_at ?? "";
        const bTime = b.supervisor_submitted_at ?? b.updated_at ?? "";
        return bTime.localeCompare(aTime);
      });

    let overdue = 0;
    let dueSoon = 0;
    for (const ev of pending) {
      if (isOverdueEvaluation(ev)) overdue += 1;
      else if (isDueSoonEvaluation(ev)) dueSoon += 1;
    }

    const completed = initialEvaluations.filter((e) => e.status === "completed").length;

    return {
      pendingEvaluations: pending,
      submittedEvaluations: submitted,
      overdueCount: overdue,
      dueSoonCount: dueSoon,
      completedProbationCount: completed,
    };
  }, [initialEvaluations]);

  const { pendingExits, historyExits } = useMemo(() => {
    const pending = exitCases
      .filter((c) => c.status === "in_progress" && c.department_status === "pending")
      .sort((a, b) => a.exit_date.localeCompare(b.exit_date));

    const history = exitCases
      .filter((c) => !(c.status === "in_progress" && c.department_status === "pending"))
      .sort((a, b) => {
        const aTime = a.department_cleared_at ?? a.updated_at ?? a.exit_date;
        const bTime = b.department_cleared_at ?? b.updated_at ?? b.exit_date;
        return bTime.localeCompare(aTime);
      });

    return { pendingExits: pending, historyExits: history };
  }, [exitCases]);

  const activeProbationList =
    probationTab === "pending" ? pendingEvaluations : submittedEvaluations;
  const activeExitList = exitTab === "pending" ? pendingExits : historyExits;

  const hasFilters =
    Boolean(search.trim()) || (section === "probation" && stageFilter !== "all");

  const filteredEvaluations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeProbationList.filter((ev) => {
      if (stageFilter !== "all" && ev.probation_record?.stage !== stageFilter) {
        return false;
      }
      if (!query) return true;

      const haystack = [
        ev.employee?.name,
        ev.employee?.staff_id,
        ev.employee?.department,
        ev.employee?.designation,
        ev.probation_record?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [activeProbationList, search, stageFilter]);

  const filteredExits = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return activeExitList;

    return activeExitList.filter((c) => {
      const haystack = [
        c.user?.name,
        c.user?.staff_id,
        c.user?.department,
        c.user?.job_title,
        c.exit_type,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [activeExitList, search]);

  const nextPendingEval = pendingEvaluations[0];
  const nextPendingExit = pendingExits[0];
  const totalPendingActions = pendingEvaluations.length + pendingExits.length;
  const totalCompleted =
    completedProbationCount +
    exitCases.filter((c) => c.department_status !== "pending").length;

  const probationDetail =
    overdueCount > 0
      ? `${overdueCount} overdue`
      : dueSoonCount > 0
        ? `${dueSoonCount} due within 7d`
        : submittedEvaluations.length > 0
          ? `${submittedEvaluations.length} submitted`
          : "All caught up";

  function resetFilters() {
    setSearch("");
    setStageFilter("all");
  }

  function handleExitUpdated(updated: ExitCase) {
    setExitCases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    router.refresh();
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 pt-0">
      <PerformancePageHeader
        icon={ClipboardCheck}
        title="Staff Reviews"
        description="Complete probationary performance evaluations and department exit clearances for your team."
        actions={
          section === "exit" && nextPendingExit ? (
            <Button onClick={() => setSelectedExitCase(nextPendingExit)}>
              Clear Next Exit
              <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
            </Button>
          ) : nextPendingEval ? (
            <Button asChild>
              <Link href={`/hr/probation/evaluations/${nextPendingEval.id}`}>
                {pendingEvaluations.length === 1 ? "Start Evaluation" : "Evaluate Next"}
                <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : nextPendingExit ? (
            <Button onClick={() => {
              setSection("exit");
              setSelectedExitCase(nextPendingExit);
            }}>
              Clear Next Exit
              <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
            </Button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              All reviews &amp; clearances up to date
            </div>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PerformanceMetric
          label="Pending Action"
          value={totalPendingActions}
          tone={totalPendingActions > 0 ? "amber" : "default"}
          detail={
            totalPendingActions > 0
              ? `${pendingEvaluations.length} probation · ${pendingExits.length} exit`
              : "No pending reviews"
          }
        />
        <PerformanceMetric
          label="Probation Evaluations"
          value={pendingEvaluations.length}
          tone={pendingEvaluations.length > 0 ? "amber" : "default"}
          detail={probationDetail}
        />
        <PerformanceMetric
          label="Exit Clearances"
          value={pendingExits.length}
          tone={pendingExits.length > 0 ? "amber" : "default"}
          detail={
            pendingExits.length > 0
              ? "Awaiting department sign-off"
              : `${historyExits.length} cleared or closed`
          }
        />
        <PerformanceMetric
          label="Completed"
          value={totalCompleted}
          tone={totalCompleted > 0 ? "primary" : "default"}
          detail="Evaluations & clearances signed"
        />
      </div>

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Tabs
              value={section}
              onValueChange={(v) => {
                setSection(v as "probation" | "exit");
                setSearch("");
              }}
            >
              <TabsList>
                <TabsTrigger value="probation" className="gap-1.5">
                  Probation Evaluations
                  {pendingEvaluations.length > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {pendingEvaluations.length}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="exit" className="gap-1.5">
                  Exit Clearances
                  {pendingExits.length > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500/15 px-1.5 text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {pendingExits.length}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
              {section === "probation" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProbationTab("pending")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      probationTab === "pending"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Pending ({pendingEvaluations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProbationTab("submitted")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      probationTab === "submitted"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Submitted ({submittedEvaluations.length})
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setExitTab("pending")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      exitTab === "pending"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Pending ({pendingExits.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExitTab("history")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      exitTab === "history"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Cleared / History ({historyExits.length})
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  section === "probation"
                    ? "Search staff, ID, milestone..."
                    : "Search exiting staff, department..."
                }
                aria-label="Search staff reviews"
                className="h-9 pl-8"
              />
            </div>

            {section === "probation" && (
              <Select
                value={stageFilter}
                onValueChange={(v) => setStageFilter(v as typeof stageFilter)}
              >
                <SelectTrigger className="h-9 w-[140px]" aria-label="Filter by stage">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  {STAGE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9">
                <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {section === "probation" ? (
          filteredEvaluations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              {hasFilters ? (
                <>
                  <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Search className="size-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold">No matching evaluations</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Try adjusting your search or stage filter.
                  </p>
                  <Button variant="outline" size="sm" onClick={resetFilters} className="mt-4">
                    Reset filters
                  </Button>
                </>
              ) : probationTab === "pending" ? (
                <>
                  <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold">You&apos;re all caught up</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    No probation evaluations are currently awaiting your review.
                  </p>
                </>
              ) : (
                <>
                  <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <ClipboardList className="size-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold">No submitted evaluations yet</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Completed and HR-submitted probation reviews will appear here.
                  </p>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="pl-5">Staff Member</TableHead>
                      <TableHead>Milestone</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="pr-5 text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredEvaluations.map((ev) => {
                      const meta = [
                        ev.employee?.designation,
                        ev.employee?.staff_id,
                        ev.employee?.department,
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      const periodStart = ev.probation_record?.start_date;
                      const periodEnd = ev.probation_record?.end_date;

                      return (
                        <TableRow key={ev.id} className="hover:bg-muted/40">
                          <TableCell className="pl-5">
                            <div className="flex items-center gap-3">
                              <div
                                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/15"
                                aria-hidden="true"
                              >
                                {getInitials(ev.employee?.name)}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {ev.employee?.name || "—"}
                                </p>
                                {meta && (
                                  <p className="truncate text-xs text-muted-foreground">
                                    {meta}
                                  </p>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm font-medium">
                              {ev.probation_record?.title || "Probation Review"}
                            </p>
                            {periodStart && periodEnd && (
                              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                {formatDate(periodStart)} – {formatDate(periodEnd)}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <p className="text-sm font-medium tabular-nums">
                              {formatDate(ev.probation_record?.end_date)}
                            </p>
                            {renderDeadlineCue(ev)}
                          </TableCell>
                          <TableCell>{renderScoreCell(ev)}</TableCell>
                          <TableCell>
                            <div>
                              {statusBadge(ev.status)}
                              {ev.status === "completed" && ev.hr_decision && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Outcome: {HR_DECISION_LABELS[ev.hr_decision]}
                                </p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="pr-5 text-right">
                            <Button
                              size="sm"
                              asChild
                              variant={ev.status === "pending_supervisor" ? "default" : "outline"}
                            >
                              <Link href={`/hr/probation/evaluations/${ev.id}`}>
                                {ev.status === "pending_supervisor" ? (
                                  <>
                                    <ClipboardCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                                    Evaluate
                                  </>
                                ) : (
                                  <>
                                    <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                                    View Form
                                  </>
                                )}
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y md:hidden">
                {filteredEvaluations.map((ev) => {
                  const meta = [
                    ev.employee?.designation,
                    ev.employee?.staff_id,
                    ev.employee?.department,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <div key={ev.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/15"
                            aria-hidden="true"
                          >
                            {getInitials(ev.employee?.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium">{ev.employee?.name || "—"}</p>
                            {meta && (
                              <p className="truncate text-xs text-muted-foreground">{meta}</p>
                            )}
                          </div>
                        </div>
                        {statusBadge(ev.status)}
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground">Milestone</p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {ev.probation_record?.title || "Probation Review"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Due Date</p>
                          <p className="mt-0.5 font-medium tabular-nums text-foreground">
                            {formatDate(ev.probation_record?.end_date)}
                          </p>
                          {renderDeadlineCue(ev)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div>{renderScoreCell(ev)}</div>
                        <Button
                          size="sm"
                          asChild
                          variant={ev.status === "pending_supervisor" ? "default" : "outline"}
                        >
                          <Link href={`/hr/probation/evaluations/${ev.id}`}>
                            {ev.status === "pending_supervisor" ? (
                              <>
                                <ClipboardCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                                Evaluate
                              </>
                            ) : (
                              <>
                                <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                                View Form
                              </>
                            )}
                          </Link>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )
        ) : filteredExits.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            {hasFilters ? (
              <>
                <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Search className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">No matching exit clearances</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Try adjusting your search query.
                </p>
                <Button variant="outline" size="sm" onClick={resetFilters} className="mt-4">
                  Reset search
                </Button>
              </>
            ) : exitTab === "pending" ? (
              <>
                <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <CheckCircle2 className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">No pending exit clearances</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  When a team member in your department submits a resignation or exits, their department clearance will appear here.
                </p>
              </>
            ) : (
              <>
                <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <UserMinus className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold">No exit clearance history yet</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Cleared and closed department exit cases will appear here.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="pl-5">Staff Member</TableHead>
                    <TableHead>Exit Details</TableHead>
                    <TableHead>Exit Date</TableHead>
                    <TableHead>Handover</TableHead>
                    <TableHead>Department Status</TableHead>
                    <TableHead className="pr-5 text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredExits.map((c) => {
                    const meta = [
                      c.user?.job_title || c.user?.role,
                      c.user?.staff_id,
                      c.user?.department,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <TableRow key={c.id} className="hover:bg-muted/40">
                        <TableCell className="pl-5">
                          <div className="flex items-center gap-3">
                            <div
                              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/15"
                              aria-hidden="true"
                            >
                              {getInitials(c.user?.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium">{c.user?.name || "—"}</p>
                              {meta && (
                                <p className="truncate text-xs text-muted-foreground">{meta}</p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium">
                            {formatEnumLabel(c.exit_type)}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Notice: {formatEnumLabel(c.notice_type)}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium tabular-nums">
                            {formatDate(c.exit_date)}
                          </p>
                          {renderExitDeadlineCue(c)}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs text-muted-foreground">
                            {c.department_tasks_handed_over === true
                              ? "Tasks handed over"
                              : c.department_tasks_handed_over === false
                                ? "Handover incomplete"
                                : "Not yet verified"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div>
                            {departmentClearanceBadge(c.department_status)}
                            {c.department_clearer?.name && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                By {c.department_clearer.name}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <Button
                            size="sm"
                            variant={c.department_status === "pending" ? "default" : "outline"}
                            onClick={() => setSelectedExitCase(c)}
                          >
                            {c.department_status === "pending" ? (
                              <>
                                <ClipboardCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                                Clear Department
                              </>
                            ) : (
                              <>
                                <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                                {c.status === "in_progress" ? "Review / Update" : "View Details"}
                              </>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y md:hidden">
              {filteredExits.map((c) => {
                const meta = [
                  c.user?.job_title || c.user?.role,
                  c.user?.staff_id,
                  c.user?.department,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <div key={c.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-primary/15"
                          aria-hidden="true"
                        >
                          {getInitials(c.user?.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{c.user?.name || "—"}</p>
                          {meta && (
                            <p className="truncate text-xs text-muted-foreground">{meta}</p>
                          )}
                        </div>
                      </div>
                      {departmentClearanceBadge(c.department_status)}
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-muted-foreground">Exit Type</p>
                        <p className="mt-0.5 font-medium text-foreground">
                          {formatEnumLabel(c.exit_type)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Exit Date</p>
                        <p className="mt-0.5 font-medium tabular-nums text-foreground">
                          {formatDate(c.exit_date)}
                        </p>
                        {renderExitDeadlineCue(c)}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        size="sm"
                        variant={c.department_status === "pending" ? "default" : "outline"}
                        onClick={() => setSelectedExitCase(c)}
                      >
                        {c.department_status === "pending" ? (
                          <>
                            <ClipboardCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                            Clear Department
                          </>
                        ) : (
                          <>
                            <Eye className="mr-1.5 size-3.5" aria-hidden="true" />
                            {c.status === "in_progress" ? "Review / Update" : "View Details"}
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <DepartmentClearanceSheet
        exitCase={selectedExitCase}
        open={Boolean(selectedExitCase)}
        onOpenChange={(open) => {
          if (!open) setSelectedExitCase(null);
        }}
        onUpdated={handleExitUpdated}
      />
    </div>
  );
}
