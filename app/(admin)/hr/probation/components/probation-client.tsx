"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addMonths,
  addYears,
  differenceInDays,
  differenceInMonths,
  differenceInYears,
  format,
} from "date-fns";
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  ClipboardCheck,
  Clock,
  FileText,
  History,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { StatsCard } from "@/components/stats-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { Employee } from "@/lib/api/employees";
import {
  getProbationDashboard,
  initiateProbationEvaluation,
  syncProbationRecords,
  triggerProbationReminders,
  type ProbationDashboardData,
  type ProbationRecord,
} from "@/lib/api/probation";
import { CreateCustomProbationDialog } from "./create-custom-probation-dialog";
import { ReviewProbationDialog } from "./review-probation-dialog";
import { StaffProbationHistorySheet } from "./staff-probation-history-sheet";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function formatTenure(dateJoined?: string | null) {
  if (!dateJoined) return "—";
  const start = new Date(dateJoined.includes("T") ? dateJoined : `${dateJoined}T00:00:00`);
  if (Number.isNaN(start.getTime())) return "—";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (start > today) return "Not yet joined";

  const years = differenceInYears(today, start);
  const afterYears = addYears(start, years);
  const months = differenceInMonths(today, afterYears);
  const afterMonths = addMonths(afterYears, months);
  const days = differenceInDays(today, afterMonths);

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} yr${years === 1 ? "" : "s"}`);
  if (months > 0) parts.push(`${months} mo${months === 1 ? "" : "s"}`);
  if (years === 0 && days > 0) parts.push(`${days} day${days === 1 ? "" : "s"}`);

  return parts.length > 0 ? parts.join(", ") : "Joined today";
}

function renderUrgencyBadge(record: ProbationRecord) {
  if (!record.is_open) {
    if (record.status === "passed") {
      return (
        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
          Passed
        </Badge>
      );
    }
    if (record.status === "failed") {
      return <Badge variant="destructive">Failed</Badge>;
    }
    return <Badge variant="secondary">Cancelled</Badge>;
  }

  const days = record.days_remaining;
  if (record.urgency === "overdue" && days !== null) {
    return (
      <Badge variant="destructive">
        Overdue by {Math.abs(days)}d
      </Badge>
    );
  }
  if (days === 0) {
    return (
      <Badge className="bg-amber-600 text-white hover:bg-amber-600">
        Due Today
      </Badge>
    );
  }
  if (record.urgency === "due_soon" && days !== null) {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Due in {days}d
      </Badge>
    );
  }
  if (days !== null) {
    return <Badge variant="outline">Due in {days}d</Badge>;
  }
  return <Badge variant="outline">Upcoming</Badge>;
}

interface ProbationClientProps {
  initialData: ProbationDashboardData;
  activeEmployees: Employee[];
}

export function ProbationClient({ initialData, activeEmployees }: ProbationClientProps) {
  const router = useRouter();
  const [data, setData] = useState<ProbationDashboardData>(initialData);
  const [tab, setTab] = useState<"active" | "custom" | "history">("active");
  const [stage, setStage] = useState("all");
  const [urgency, setUrgency] = useState("all");
  const [department, setDepartment] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [evaluatingRecordId, setEvaluatingRecordId] = useState<string | null>(null);

  const [customDialogOpen, setCustomDialogOpen] = useState(false);
  const [preselectedUserId, setPreselectedUserId] = useState<string | null>(null);
  const [reviewRecord, setReviewRecord] = useState<ProbationRecord | null>(null);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getProbationDashboard({
        tab,
        stage,
        urgency,
        department,
        search: search.trim() || undefined,
      });
      setData(next);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load probation records.",
      );
    } finally {
      setLoading(false);
    }
  }, [tab, stage, urgency, department, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDashboard();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchDashboard]);

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await syncProbationRecords();
      toast.success(
        `Synced staff milestones (${result.confirmed} confirmed, ${result.auto_passed ?? 0} past milestones passed, ${result.seeded} seeded).`,
      );
      await fetchDashboard();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to sync records.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleSendReminders() {
    setReminding(true);
    try {
      const result = await triggerProbationReminders();
      toast.success(
        result.sent > 0
          ? `Sent ${result.sent} probation reminder(s) to HR.`
          : "No new due or overdue reminders to send right now.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to send reminders.",
      );
    } finally {
      setReminding(false);
    }
  }

  function handleMutationComplete() {
    fetchDashboard();
    setHistoryRefreshKey((k) => k + 1);
  }

  async function handleOpenEvaluation(record: ProbationRecord) {
    if (record.evaluation?.id) {
      router.push(`/hr/probation/evaluations/${record.evaluation.id}`);
      return;
    }
    setEvaluatingRecordId(record.id);
    try {
      const evaluation = await initiateProbationEvaluation(record.id);
      router.push(`/hr/probation/evaluations/${evaluation.id}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to open evaluation form.",
      );
      setEvaluatingRecordId(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 pt-0">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Probation Tracker</h1>
          <p className="text-sm text-muted-foreground">
            Track 1-month, 3-month, 6-month, and 1-year confirmations plus custom probation periods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSync}
            disabled={syncing}
            title="Create missing milestones from join dates, confirm staff at 1+ year, and mark elapsed past milestones as passed"
          >
            {syncing ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-1.5 h-4 w-4" />
            )}
            Sync Staff
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSendReminders}
            disabled={reminding}
          >
            {reminding ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <BellRing className="mr-1.5 h-4 w-4" />
            )}
            Send Due Reminders
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setPreselectedUserId(null);
              setCustomDialogOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Put Staff on Custom Probation
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatsCard
          title="On Probation"
          icon={Clock}
          value={data.stats.active_on_probation}
          description="Awaiting 1-year confirmation"
          variant="dashboard"
          cardColor="blue"
        />
        <StatsCard
          title="Due in 14 Days"
          icon={CalendarClock}
          value={data.stats.due_within_14_days}
          description="Upcoming reviews"
          variant="dashboard"
          cardColor="yellow"
        />
        <StatsCard
          title="Overdue Reviews"
          icon={AlertTriangle}
          value={data.stats.overdue}
          description="Require immediate HR action"
          variant="dashboard"
          cardColor="red"
        />
        <StatsCard
          title="Custom Probations"
          icon={ClipboardCheck}
          value={data.stats.active_custom}
          description="Active custom watches"
          variant="dashboard"
          cardColor="orange"
        />
        <StatsCard
          title="Confirmed Staff"
          icon={ShieldCheck}
          value={data.stats.confirmed_staff}
          description="Completed 1-year milestone"
          variant="dashboard"
          cardColor="green"
        />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
              <TabsList>
                <TabsTrigger value="active">Active Queue</TabsTrigger>
                <TabsTrigger value="custom">Custom Probations</TabsTrigger>
                <TabsTrigger value="history">History & Completed</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search staff or title..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8"
                />
              </div>

              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Stage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stages</SelectItem>
                  <SelectItem value="1_month">1 Month</SelectItem>
                  <SelectItem value="3_months">3 Months</SelectItem>
                  <SelectItem value="6_months">6 Months</SelectItem>
                  <SelectItem value="1_year">1 Year Confirmation</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>

              {tab !== "history" && (
                <Select value={urgency} onValueChange={setUrgency}>
                  <SelectTrigger className="w-36">
                    <SelectValue placeholder="Urgency" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Urgency</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="due_soon">Due Soon (7d)</SelectItem>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                  </SelectContent>
                </Select>
              )}

              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Departments</SelectItem>
                  {data.departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Staff Member</TableHead>
                  <TableHead>Joined / Tenure</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && data.records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                      Loading probation records...
                    </TableCell>
                  </TableRow>
                ) : data.records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      No probation records match the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.records.map((record) => {
                    const emp = record.user;
                    return (
                      <TableRow key={record.id}>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {emp?.name || "Unknown Staff"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {emp?.staff_id}
                              {emp?.department ? ` · ${emp.department}` : ""}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="text-sm">
                          <p className="font-medium">
                            {formatDate(emp?.date_joined)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatTenure(emp?.date_joined)}
                          </p>
                        </TableCell>

                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {record.type === "custom" && (
                                <Badge variant="secondary">Custom</Badge>
                              )}
                              <span className="text-sm font-medium">{record.title}</span>
                              {record.evaluation && (
                                <Badge
                                  variant="outline"
                                  className={
                                    record.evaluation.status === "pending_hr"
                                      ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
                                      : record.evaluation.status === "completed"
                                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                                        : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                                  }
                                >
                                  {record.evaluation.status === "pending_supervisor"
                                    ? "Pending Supervisor"
                                    : record.evaluation.status === "pending_hr"
                                      ? `Pending HR · ${record.evaluation.total_score ?? 0}/50`
                                      : `Evaluated · ${record.evaluation.total_score ?? 0}/50`}
                                </Badge>
                              )}
                            </div>
                            {record.reason && (
                              <p className="line-clamp-1 max-w-xs text-xs text-muted-foreground">
                                {record.reason}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-sm">
                          <p className="font-medium">{formatDate(record.end_date)}</p>
                          {(record.type === "custom" || record.original_end_date) && (
                            <p className="text-xs text-muted-foreground">
                              {record.type === "custom"
                                ? `Started ${formatDate(record.start_date)}`
                                : ""}
                              {record.type === "custom" && record.original_end_date
                                ? " · "
                                : ""}
                              {record.original_end_date
                                ? `Extended from ${formatDate(record.original_end_date)}`
                                : ""}
                            </p>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            {renderUrgencyBadge(record)}
                            {record.status === "extended" && (
                              <span className="text-[11px] font-medium text-amber-600">
                                Extended
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                aria-label={`Actions for ${emp?.name || "staff member"}`}
                                disabled={evaluatingRecordId === record.id}
                              >
                                {evaluatingRecordId === record.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <MoreHorizontal className="h-4 w-4" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => handleOpenEvaluation(record)}
                              >
                                <FileText className="mr-2 h-4 w-4" />
                                {record.evaluation ? "Open Evaluation Form" : "Evaluate"}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setHistoryUserId(record.user_id)}
                              >
                                <History className="mr-2 h-4 w-4" />
                                View Staff History
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <CreateCustomProbationDialog
        open={customDialogOpen}
        onOpenChange={setCustomDialogOpen}
        employees={activeEmployees}
        preselectedUserId={preselectedUserId}
        onCreated={handleMutationComplete}
      />

      <ReviewProbationDialog
        record={reviewRecord}
        open={!!reviewRecord}
        onOpenChange={(open) => {
          if (!open) setReviewRecord(null);
        }}
        onReviewed={handleMutationComplete}
      />

      <StaffProbationHistorySheet
        userId={historyUserId}
        open={!!historyUserId}
        onOpenChange={(open) => {
          if (!open) setHistoryUserId(null);
        }}
        onReviewRecord={(rec) => setReviewRecord(rec)}
        onCreateCustom={(uid) => {
          setPreselectedUserId(uid);
          setCustomDialogOpen(true);
        }}
        onChanged={handleMutationComplete}
        refreshKey={historyRefreshKey}
      />
    </div>
  );
}
