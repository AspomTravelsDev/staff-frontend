"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Eye,
  RotateCcw,
  Search,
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
import type { ProbationEvaluation, ProbationStage } from "@/lib/api/probation";

const STAGE_OPTIONS: { value: "all" | ProbationStage; label: string }[] = [
  { value: "all", label: "All Stages" },
  { value: "1_month", label: "1-Month" },
  { value: "3_months", label: "3-Month" },
  { value: "6_months", label: "6-Month" },
  { value: "1_year", label: "1-Year" },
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
}: {
  initialEvaluations: ProbationEvaluation[];
}) {
  const [tab, setTab] = useState<"pending" | "submitted">("pending");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | ProbationStage>("all");

  const {
    pendingEvaluations,
    submittedEvaluations,
    overdueCount,
    dueSoonCount,
    pendingHrCount,
    completedCount,
    avgScore,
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

    const pendingHr = initialEvaluations.filter((e) => e.status === "pending_hr").length;
    const completed = initialEvaluations.filter((e) => e.status === "completed").length;

    const scored = initialEvaluations.filter((e) => e.total_score !== null);
    const avg =
      scored.length > 0
        ? (
            scored.reduce((sum, e) => sum + (e.total_score ?? 0), 0) / scored.length
          ).toFixed(1)
        : null;

    return {
      pendingEvaluations: pending,
      submittedEvaluations: submitted,
      overdueCount: overdue,
      dueSoonCount: dueSoon,
      pendingHrCount: pendingHr,
      completedCount: completed,
      avgScore: avg,
    };
  }, [initialEvaluations]);

  const activeList = tab === "pending" ? pendingEvaluations : submittedEvaluations;
  const hasFilters = Boolean(search.trim()) || stageFilter !== "all";

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeList.filter((ev) => {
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
  }, [activeList, search, stageFilter]);

  const nextPending = pendingEvaluations[0];
  const urgentTotal = overdueCount + dueSoonCount;

  const urgentDetail =
    overdueCount > 0 && dueSoonCount > 0
      ? `${overdueCount} overdue · ${dueSoonCount} due within 7d`
      : overdueCount > 0
        ? `${overdueCount} overdue`
        : dueSoonCount > 0
          ? "Due within 7 days"
          : "No urgent deadlines";

  function resetFilters() {
    setSearch("");
    setStageFilter("all");
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 pt-0">
      <PerformancePageHeader
        icon={ClipboardCheck}
        title="Probation Evaluations"
        description="Review and submit probationary performance evaluations for staff in your department."
        actions={
          nextPending ? (
            <Button asChild>
              <Link href={`/hr/probation/evaluations/${nextPending.id}`}>
                {pendingEvaluations.length === 1 ? "Start Evaluation" : "Evaluate Next"}
                <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              All reviews up to date
            </div>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PerformanceMetric
          label="Pending Your Review"
          value={pendingEvaluations.length}
          tone={pendingEvaluations.length > 0 ? "amber" : "default"}
          detail={
            pendingEvaluations.length > 0
              ? "Awaiting supervisor evaluation"
              : "All caught up"
          }
        />
        <PerformanceMetric
          label="Urgent Deadlines"
          value={urgentTotal}
          tone={urgentTotal > 0 ? "amber" : "default"}
          detail={urgentDetail}
        />
        <PerformanceMetric
          label="With HR"
          value={pendingHrCount}
          tone="default"
          detail="Submitted, awaiting HR sign-off"
        />
        <PerformanceMetric
          label="Completed"
          value={completedCount}
          tone={completedCount > 0 ? "primary" : "default"}
          detail={avgScore !== null ? `Avg score ${avgScore} / 50` : "Finalized evaluations"}
        />
      </div>

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b px-4 py-3 sm:px-5 md:flex-row md:items-center md:justify-between">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="pending" className="gap-1.5">
                Pending My Review
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-foreground">
                  {pendingEvaluations.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="submitted" className="gap-1.5">
                Submitted / Completed
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums text-foreground">
                  {submittedEvaluations.length}
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff, ID, milestone..."
                aria-label="Search probation evaluations"
                className="h-9 pl-8"
              />
            </div>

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

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9">
                <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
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
            ) : tab === "pending" ? (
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
                  {filtered.map((ev) => {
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
              {filtered.map((ev) => {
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
        )}
      </section>
    </div>
  );
}
