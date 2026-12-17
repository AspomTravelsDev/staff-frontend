"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Inbox,
  Laptop,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  UserMinus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { initiateHrExitCase, type ExitCase, type ExitCategory, type ExitNoticeType } from "@/lib/api/exit-cases";
import type { Employee } from "@/lib/api/employees";
import { getInitials } from "@/lib/utils";
import { userHasAnyRole, type User } from "@/types/user-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";

type TabFilter = "needs_action" | "in_progress" | "completed" | "all";

function formatExitDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function getExitCountdown(exitCase: ExitCase) {
  if (exitCase.status === "completed") {
    return { label: "Cleared", tone: "emerald" as const };
  }
  const parsed = new Date(
    exitCase.exit_date.includes("T") ? exitCase.exit_date : `${exitCase.exit_date}T00:00:00`
  );
  if (Number.isNaN(parsed.getTime())) {
    return { label: "Scheduled", tone: "neutral" as const };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = differenceInCalendarDays(parsed, today);
  if (diff < 0) return { label: `${Math.abs(diff)}d past exit`, tone: "destructive" as const };
  if (diff === 0) return { label: "Exiting today", tone: "amber" as const };
  if (diff <= 7) return { label: `In ${diff}d`, tone: "amber" as const };
  return { label: `In ${diff}d`, tone: "neutral" as const };
}

function StageChip({ label, status }: { label: string; status: string }) {
  if (status === "cleared") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        {label}
      </span>
    );
  }
  if (status === "declined") {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
        <XCircle className="h-3 w-3" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
      <Clock className="h-3 w-3" />
      {label}
    </span>
  );
}

function getActionForUser(exitCase: ExitCase, currentUser: User): { needsAction: boolean; label: string } {
  if (exitCase.status === "completed") {
    return { needsAction: false, label: "View Record" };
  }

  const isHrOrSuper = userHasAnyRole(currentUser, ["hr", "super"]);
  const isAdmin = userHasAnyRole(currentUser, ["admin"]);
  const isIct = userHasAnyRole(currentUser, ["it", "admin", "super"]);
  const isFinance = userHasAnyRole(currentUser, ["account", "super"]);
  const isDeptSupervisor =
    Boolean(currentUser.is_supervisor) &&
    Boolean(currentUser.department) &&
    currentUser.department === exitCase.user?.department;

  const prereqsCleared =
    exitCase.department_status === "cleared" &&
    exitCase.ict_status === "cleared" &&
    exitCase.finance_status === "cleared";

  if ((isHrOrSuper || isAdmin) && prereqsCleared && exitCase.hr_status !== "cleared") {
    return { needsAction: true, label: "Final Sign-Off" };
  }
  if (isIct && exitCase.ict_status === "pending") {
    return { needsAction: true, label: "Clear ICT" };
  }
  if (isFinance && exitCase.finance_status === "pending") {
    return { needsAction: true, label: "Clear Finance" };
  }
  if ((isDeptSupervisor || isHrOrSuper) && exitCase.department_status === "pending") {
    return { needsAction: true, label: "Clear Dept" };
  }
  if (isHrOrSuper && exitCase.interview_status === "submitted") {
    return { needsAction: true, label: "Review Interview" };
  }

  return { needsAction: false, label: "Open Case" };
}

export function OffboardingListClient({
  cases,
  employees,
  canInitiate,
  currentUser,
}: {
  cases: ExitCase[];
  employees: Employee[];
  canInitiate: boolean;
  currentUser: User;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabFilter>("needs_action");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [open, setOpen] = useState(false);

  const [userId, setUserId] = useState("");
  const [exitCategory, setExitCategory] = useState<ExitCategory>("involuntary");
  const [exitType, setExitType] = useState<"resignation" | "laid_off" | "termination" | "contract_ended" | "other">("termination");
  const [noticeType, setNoticeType] = useState<ExitNoticeType>("not_applicable");
  const [exitDate, setExitDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState("");

  const canViewInterview = userHasAnyRole(currentUser, ["hr", "super", "md", "mp"]);

  const roleSubtitle = (() => {
    if (userHasAnyRole(currentUser, ["hr", "super", "md", "mp"])) {
      return "Track resignations, departmental clearance, early gadget returns, finance obligations, and exit interviews.";
    }
    if (userHasAnyRole(currentUser, ["it", "admin"])) {
      return "Inspect returned gadgets against their assigned condition, log damage fees, and complete ICT clearance.";
    }
    if (userHasAnyRole(currentUser, ["account"])) {
      return "Verify staff loans, salary advances, and ICT damage obligations to complete Finance clearance.";
    }
    return "Confirm task handover and complete department clearance for your team.";
  })();

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const c of cases) {
      if (c.user?.department) set.add(c.user.department);
    }
    return Array.from(set).sort();
  }, [cases]);

  const metrics = useMemo(() => {
    let active = 0;
    let completed = 0;
    let needsAction = 0;
    let exitingSoon = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const c of cases) {
      if (c.status === "completed") {
        completed++;
      } else if (c.status === "in_progress") {
        active++;
        const parsed = new Date(c.exit_date.includes("T") ? c.exit_date : `${c.exit_date}T00:00:00`);
        if (!Number.isNaN(parsed.getTime()) && differenceInCalendarDays(parsed, today) <= 7) {
          exitingSoon++;
        }
      }
      if (getActionForUser(c, currentUser).needsAction) {
        needsAction++;
      }
    }

    return { active, completed, needsAction, exitingSoon, total: cases.length };
  }, [cases, currentUser]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (tab === "needs_action" && !getActionForUser(c, currentUser).needsAction) return false;
      if (tab === "in_progress" && c.status !== "in_progress") return false;
      if (tab === "completed" && c.status !== "completed") return false;
      if (departmentFilter !== "all" && c.user?.department !== departmentFilter) return false;
      if (q) {
        const matchesSearch =
          (c.user?.name || "").toLowerCase().includes(q) ||
          (c.user?.department || "").toLowerCase().includes(q) ||
          (c.user?.email || "").toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }
      return true;
    });
  }, [cases, tab, departmentFilter, search, currentUser]);

  const hasActiveFilters = search.trim() !== "" || departmentFilter !== "all";

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) {
      toast.error("Please select a staff member.");
      return;
    }

    startTransition(async () => {
      const res = await initiateHrExitCase({
        user_id: userId,
        exit_category: exitCategory,
        exit_type: exitType,
        notice_type: noticeType,
        exit_date: exitDate,
        resignation_note: note.trim() || null,
      });

      if (res.error) {
        toast.error(res.error);
        return;
      }

      toast.success("Exit case initiated.");
      setOpen(false);
      router.refresh();
      if (res.data?.id) {
        router.push(`/hr/offboarding/${res.data.id}`);
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Exit &amp; Offboarding</h1>
          <p className="text-sm text-muted-foreground">{roleSubtitle}</p>
        </div>

        {canInitiate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Initiate Exit Case
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Initiate Exit &amp; Offboarding</DialogTitle>
                <DialogDescription>
                  Create an exit case for voluntary or involuntary separation.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Staff Member</Label>
                  <Select value={userId} onValueChange={setUserId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select active staff..." />
                    </SelectTrigger>
                    <SelectContent>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.firstName} {emp.lastName} — {emp.department || emp.role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Category</Label>
                    <Select value={exitCategory} onValueChange={(v) => setExitCategory(v as ExitCategory)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="voluntary">Voluntary</SelectItem>
                        <SelectItem value="involuntary">Involuntary</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Exit Type</Label>
                    <Select value={exitType} onValueChange={(v) => setExitType(v as typeof exitType)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="resignation">Resignation</SelectItem>
                        <SelectItem value="termination">Termination</SelectItem>
                        <SelectItem value="laid_off">Laid Off / Reorganization</SelectItem>
                        <SelectItem value="contract_ended">Contract Ended</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Notice Type</Label>
                    <Select value={noticeType} onValueChange={(v) => setNoticeType(v as ExitNoticeType)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="not_applicable">N/A (HR Initiated)</SelectItem>
                        <SelectItem value="2_weeks">2 Weeks Notice</SelectItem>
                        <SelectItem value="1_month">1 Month Notice</SelectItem>
                        <SelectItem value="immediate_no_pay">Immediate (No Notice / Blacklist)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Exit Date</Label>
                    <Input type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} required />
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                  <Laptop className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>
                    Assigned gadgets will automatically enter early clearance, and open loans/advances will surface for Finance.
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label>Notes</Label>
                  <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional context..." />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isPending}>
                    {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Initiate Case
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Operational Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Awaiting Your Action", value: metrics.needsAction, highlight: metrics.needsAction > 0 },
          { label: "Active Offboardings", value: metrics.active, highlight: false },
          { label: "Exiting Within 7 Days", value: metrics.exitingSoon, highlight: false },
          { label: "Completed Clearances", value: metrics.completed, highlight: false },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">{stat.label}</div>
              <div className={`mt-1 text-2xl font-bold tabular-nums ${stat.highlight ? "text-primary" : "text-foreground"}`}>
                {stat.value}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter & View Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabFilter)}>
          <TabsList>
            <TabsTrigger value="needs_action" className="gap-1.5">
              Needs Action
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {metrics.needsAction}
              </span>
            </TabsTrigger>
            <TabsTrigger value="in_progress" className="gap-1.5">
              Active
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {metrics.active}
              </span>
            </TabsTrigger>
            <TabsTrigger value="completed" className="gap-1.5">
              Completed
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {metrics.completed}
              </span>
            </TabsTrigger>
            <TabsTrigger value="all" className="gap-1.5">
              All
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {metrics.total}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search name, email, dept..."
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {departments.length > 0 && (
            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Operations Table */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              {cases.length === 0 ? <UserMinus className="h-5 w-5" /> : <Inbox className="h-5 w-5" />}
            </div>
            <h3 className="mt-3 text-sm font-semibold">
              {cases.length === 0
                ? "No exit cases initiated yet"
                : tab === "needs_action" && !hasActiveFilters
                  ? "You are all caught up"
                  : "No matching exit cases"}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {cases.length === 0
                ? "When a staff member submits a resignation or HR initiates an exit, clearance tracking appears here."
                : tab === "needs_action" && !hasActiveFilters
                  ? "There are no offboarding stages waiting on your action right now."
                  : "Try adjusting your search query, department filter, or status tab."}
            </p>
            <div className="mt-4 flex gap-2">
              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setDepartmentFilter("all");
                  }}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset Filters
                </Button>
              )}
              {tab === "needs_action" && cases.length > 0 && (
                <Button type="button" size="sm" variant="outline" onClick={() => setTab("all")}>
                  View All Cases
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Exit Date</TableHead>
                  <TableHead>Clearance Progress</TableHead>
                  {canViewInterview && <TableHead>Interview</TableHead>}
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c) => {
                  const countdown = getExitCountdown(c);
                  const action = getActionForUser(c, currentUser);
                  const clearedCount = [
                    c.department_status,
                    c.ict_status,
                    c.finance_status,
                    c.hr_status,
                  ].filter((s) => s === "cleared").length;

                  return (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                            {getInitials(c.user?.name || "?")}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-sm truncate">
                                {c.user?.name || "Unknown Staff"}
                              </span>
                              {c.blacklisted_for_no_notice && (
                                <Badge variant="destructive" className="h-5 gap-1 px-1.5 text-[10px]">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  No Notice
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              {c.user?.department || "—"} · {c.user?.job_title || c.user?.role || "Staff"}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium tabular-nums">
                              {formatExitDate(c.exit_date)}
                            </span>
                            <Badge
                              variant={
                                countdown.tone === "destructive"
                                  ? "destructive"
                                  : countdown.tone === "emerald"
                                    ? "outline"
                                    : "secondary"
                              }
                              className={
                                countdown.tone === "amber"
                                  ? "bg-amber-500/15 text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                                  : countdown.tone === "emerald"
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                    : ""
                              }
                            >
                              {countdown.label}
                            </Badge>
                          </div>
                          <div className="text-[11px] capitalize text-muted-foreground">
                            {String(c.notice_type || c.exit_type).replace(/_/g, " ")}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <StageChip label="Dept" status={c.department_status} />
                            <StageChip label="ICT" status={c.ict_status} />
                            <StageChip label="Fin" status={c.finance_status} />
                            <StageChip label="HR" status={c.hr_status} />
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {clearedCount}/4 stages cleared
                          </div>
                        </div>
                      </TableCell>

                      {canViewInterview && (
                        <TableCell>
                          <Badge
                            variant={c.interview_status === "pending" ? "secondary" : "outline"}
                            className={
                              c.interview_status !== "pending"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 capitalize"
                                : "capitalize"
                            }
                          >
                            {c.interview_status}
                          </Badge>
                        </TableCell>
                      )}

                      <TableCell className="text-right">
                        <Button
                          asChild
                          size="sm"
                          variant={action.needsAction ? "default" : "outline"}
                        >
                          <Link href={`/hr/offboarding/${c.id}`}>
                            {action.label}
                            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
