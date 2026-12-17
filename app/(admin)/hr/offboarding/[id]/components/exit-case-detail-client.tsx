"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Laptop,
  Loader2,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  clearDepartmentStage,
  clearFinanceStage,
  clearHrStage,
  clearIctStage,
  resendClearanceEmail,
  reviewExitInterview,
  type ExitAssetStatus,
  type ExitCase,
  type FinanceObligationItem,
  type HrChecklistItem,
  type IctChecklistItem,
} from "@/lib/api/exit-cases";
import { ExitClearanceDownloadButton } from "@/lib/pdf/exit-clearance-pdf";
import { IctGadgetInspectDialog, formatAssetTag } from "./ict-gadget-inspect-dialog";
import { getInitials } from "@/lib/utils";
import { userHasAnyRole, type User } from "@/types/user-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

function formatSafeDate(dateStr?: string | null, withTime = false) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return format(parsed, withTime ? "d MMM yyyy, HH:mm" : "d MMM yyyy");
}

function StatusPill({ status }: { status: string }) {
  if (status === "cleared" || status === "completed" || status === "reviewed") {
    return (
      <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300 capitalize">
        <CheckCircle2 className="mr-1 h-3 w-3" />
        {status}
      </Badge>
    );
  }
  if (status === "declined") {
    return (
      <Badge variant="destructive" className="capitalize">
        <XCircle className="mr-1 h-3 w-3" />
        {status}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="capitalize">
      <Clock className="mr-1 h-3 w-3" />
      {status}
    </Badge>
  );
}

function YesNoToggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm font-medium">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex rounded-md border bg-muted/40 p-0.5"
      >
        {[
          { label: "Yes", val: true },
          { label: "No", val: false },
        ].map((opt) => {
          const active = value === opt.val;
          return (
            <button
              key={opt.label}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(opt.val)}
              className={`rounded px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 ${
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AuditFooter({
  status,
  actorName,
  jobTitle,
  timestamp,
}: {
  status: string;
  actorName?: string | null;
  jobTitle?: string | null;
  timestamp?: string | null;
}) {
  if (status === "pending" || !actorName) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
      <span>
        {status === "cleared" ? "Cleared" : "Declined"} by{" "}
        <strong className="text-foreground">{actorName}</strong>
        {jobTitle ? ` (${jobTitle})` : ""}
      </span>
      <span className="tabular-nums">{formatSafeDate(timestamp, true)}</span>
    </div>
  );
}

function sourceBadge(source?: string) {
  switch (source) {
    case "loan":
      return <Badge variant="outline" className="text-xs">Staff Loan</Badge>;
    case "salary_advance":
      return <Badge variant="outline" className="text-xs">Salary Advance</Badge>;
    case "ict_damage":
      return <Badge variant="destructive" className="text-xs">ICT Damage</Badge>;
    default:
      return <Badge variant="secondary" className="text-xs">Manual</Badge>;
  }
}

export function ExitCaseDetailClient({ exitCase, currentUser }: { exitCase: ExitCase; currentUser: User }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const canDept =
    exitCase.permissions?.can_clear_department ??
    (userHasAnyRole(currentUser, ["hr", "super"]) ||
      (Boolean(currentUser.is_supervisor) &&
        Boolean(currentUser.department) &&
        currentUser.department === exitCase.user?.department));
  const canIct = exitCase.permissions?.can_clear_ict ?? userHasAnyRole(currentUser, ["it", "admin", "super"]);
  const canFinance = exitCase.permissions?.can_clear_finance ?? userHasAnyRole(currentUser, ["account", "super"]);
  const canHr = exitCase.permissions?.can_clear_hr ?? userHasAnyRole(currentUser, ["hr", "admin", "super"]);
  const canViewInterview = exitCase.permissions?.can_review_interview ?? userHasAnyRole(currentUser, ["hr", "super", "md", "mp"]);
  const isFullOversight = userHasAnyRole(currentUser, ["hr", "super", "md", "mp"]);
  const hasAnyActionableStage = canDept || canIct || canFinance || canHr;
  const [showAllStages, setShowAllStages] = useState<boolean>(isFullOversight || !hasAnyActionableStage);

  const showDeptCard = showAllStages || canDept;
  const showIctCard = showAllStages || canIct;
  const showFinanceCard = showAllStages || canFinance;
  const showHrCard = showAllStages || canHr;

  // Department state
  const [deptHandover, setDeptHandover] = useState<boolean>(exitCase.department_tasks_handed_over ?? true);
  const [deptNotes, setDeptNotes] = useState(exitCase.department_notes || "");

  // ICT state (strip untouched legacy placeholder rows so only real/added items appear)
  const [ictChecklist, setIctChecklist] = useState<IctChecklistItem[]>(() =>
    (exitCase.ict_assets_checklist || []).filter(
      (item) =>
        !(
          ["phone", "cug_line", "laptop_tablet"].includes(item.key) &&
          (item.status === "pending" || item.status === "not_applicable") &&
          !item.notes?.trim() &&
          !(item.estimated_cost && item.estimated_cost > 0)
        )
    )
  );
  const [ictComments, setIctComments] = useState(exitCase.ict_equipment_comments || "");

  // Finance state
  const initialObligations =
    exitCase.finance_obligations && exitCase.finance_obligations.length > 0
      ? exitCase.finance_obligations
      : exitCase.auto_finance_obligations || [];
  const [finHasObligations, setFinHasObligations] = useState<boolean>(
    exitCase.finance_has_obligations ?? initialObligations.length > 0
  );
  const [finObligations, setFinObligations] = useState<FinanceObligationItem[]>(initialObligations);
  const [finNotes, setFinNotes] = useState(exitCase.finance_notes || "");

  // HR Final state
  const [hrChecklist, setHrChecklist] = useState<HrChecklistItem[]>(exitCase.hr_assets_checklist || []);
  const [hrComment, setHrComment] = useState(exitCase.hr_final_comment || "");
  const [overridePending, setOverridePending] = useState(false);
  const [deactivateUser, setDeactivateUser] = useState(false);

  // Interview review state
  const [interviewerComments, setInterviewerComments] = useState(exitCase.interviewer_comments || "");

  const handleAction = (fn: () => Promise<{ error?: string; message?: string }>) => {
    startTransition(async () => {
      const res = await fn();
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message || "Saved.");
      router.refresh();
    });
  };

  const gadgets = exitCase.assigned_gadgets || [];
  const inspectedGadgetsCount = gadgets.filter((g) => Boolean(g.return_condition_rating)).length;
  const totalDamageFees = gadgets.reduce((sum, g) => sum + Number(g.damage_assessment_fee || 0), 0);

  const financeBreakdown = useMemo(() => {
    let loans = 0;
    let advances = 0;
    let ictDamage = 0;
    for (const ob of finObligations) {
      if (ob.source === "loan") loans++;
      else if (ob.source === "salary_advance") advances++;
      else if (ob.source === "ict_damage") ictDamage++;
    }
    return { loans, advances, ictDamage };
  }, [finObligations]);

  const financeTotals = useMemo(() => {
    if (!finHasObligations) return { total: 0, unsettled: 0 };
    return finObligations.reduce(
      (acc, item) => {
        const amt = Number(item.amount || 0);
        acc.total += amt;
        if (!item.settled) acc.unsettled += amt;
        return acc;
      },
      { total: 0, unsettled: 0 }
    );
  }, [finHasObligations, finObligations]);

  const stageSummary = [
    {
      key: "dept",
      label: "Employee's Department",
      status: exitCase.department_status,
      at: exitCase.department_cleared_at,
    },
    {
      key: "ict",
      label: "ICT Clearance",
      status: exitCase.ict_status,
      at: exitCase.ict_cleared_at,
    },
    {
      key: "finance",
      label: "Finance Clearance",
      status: exitCase.finance_status,
      at: exitCase.finance_cleared_at,
    },
    {
      key: "hr",
      label: "HR / Admin Final",
      status: exitCase.hr_status,
      at: exitCase.hr_cleared_at,
    },
  ];

  const clearedCount = stageSummary.filter((s) => s.status === "cleared").length;
  const prereqsPending = stageSummary
    .filter((s) => s.key !== "hr" && s.status !== "cleared")
    .map((s) => s.label);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">
              {getInitials(exitCase.user?.name || "?")}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl">{exitCase.user?.name || "Staff Member"}</CardTitle>
                <StatusPill status={exitCase.status} />
                {exitCase.blacklisted_for_no_notice && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    No Notice · Blacklisted
                  </Badge>
                )}
              </div>
              <CardDescription className="mt-1">
                {exitCase.user?.department || "—"} · {exitCase.user?.job_title || exitCase.user?.role} · Exit Date:{" "}
                <strong className="text-foreground">{formatSafeDate(exitCase.exit_date)}</strong>
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ExitClearanceDownloadButton exitCase={exitCase} />
            {canHr && exitCase.status === "completed" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => handleAction(() => resendClearanceEmail(exitCase.id))}
              >
                <Mail className="mr-2 h-4 w-4" />
                Email Personal Copy
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Column */}
        <div className="lg:col-span-8">
          <Tabs defaultValue="clearance">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabsList>
                <TabsTrigger value="clearance">
                  {showAllStages ? "Clearance Stages" : "My Clearance Workspace"}
                </TabsTrigger>
                {canViewInterview && (
                  <TabsTrigger value="interview" className="gap-1.5">
                    Exit Interview
                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium capitalize">
                      {exitCase.interview_status}
                    </span>
                  </TabsTrigger>
                )}
              </TabsList>

              {!isFullOversight && hasAnyActionableStage && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAllStages((prev) => !prev)}
                  className="text-xs text-muted-foreground"
                >
                  {showAllStages ? (
                    <>
                      <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                      Show My Stage Only
                    </>
                  ) : (
                    <>
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      View All Stages
                    </>
                  )}
                </Button>
              )}
            </div>

            <TabsContent value="clearance" className="mt-4 space-y-5">
              {/* Employee's Department */}
              {showDeptCard && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Employee&apos;s Department</CardTitle>
                    <CardDescription>Confirm tasks are concluded and thoroughly handed over.</CardDescription>
                  </div>
                  <StatusPill status={exitCase.department_status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  <YesNoToggle
                    label="Tasks concluded and handed over?"
                    value={deptHandover}
                    onChange={setDeptHandover}
                    disabled={!canDept}
                  />
                  <Textarea
                    rows={2}
                    placeholder="Department handover remarks..."
                    value={deptNotes}
                    onChange={(e) => setDeptNotes(e.target.value)}
                    disabled={!canDept}
                  />
                  {canDept && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearDepartmentStage(exitCase.id, {
                              decision: "cleared",
                              tasks_handed_over: deptHandover,
                              notes: deptNotes,
                            })
                          )
                        }
                      >
                        Clear Department
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearDepartmentStage(exitCase.id, {
                              decision: "declined",
                              tasks_handed_over: deptHandover,
                              notes: deptNotes,
                            })
                          )
                        }
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                  <AuditFooter
                    status={exitCase.department_status}
                    actorName={exitCase.department_clearer?.name}
                    jobTitle={exitCase.department_cleared_job_title}
                    timestamp={exitCase.department_cleared_at}
                  />
                </CardContent>
              </Card>
              )}

              {/* ICT Clearance */}
              {showIctCard && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">ICT Clearance &amp; Assigned Gadgets</CardTitle>
                    <CardDescription>
                      Inspect assigned devices directly against their baseline condition and add any untracked items if needed.
                    </CardDescription>
                  </div>
                  <StatusPill status={exitCase.ict_status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-semibold text-muted-foreground">
                      <span className="flex items-center gap-2">
                        <Laptop className="h-3.5 w-3.5" />
                        Assigned Inventory Gadgets ({gadgets.length})
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {gadgets.length > 0 && (
                          <span className="tabular-nums font-medium">
                            {inspectedGadgetsCount}/{gadgets.length} inspected
                          </span>
                        )}
                        {totalDamageFees > 0 && (
                          <span className="font-medium text-destructive tabular-nums">
                            Fees: ₦{totalDamageFees.toLocaleString()}
                          </span>
                        )}
                        {canIct && (
                          <Link
                            href="/admin/inventory"
                            className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                          >
                            Gadget Assignments
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                    {gadgets.length === 0 ? (
                      <p className="p-3 text-xs text-muted-foreground">
                        No inventory gadgets currently assigned to this employee.
                      </p>
                    ) : (
                      <div className="divide-y">
                        {gadgets.map((g) => (
                          <div
                            key={`${g.inventory_item_id}-${g.assignment_id}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="font-medium">{g.name}</span>
                                {g.serial_number && (
                                  <span className="font-mono text-xs text-muted-foreground">
                                    SN: {g.serial_number}
                                  </span>
                                )}
                                {g.asset_tag && (
                                  <span
                                    className="font-mono text-xs text-muted-foreground"
                                    title={g.asset_tag}
                                  >
                                    {formatAssetTag(g.asset_tag)}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                <span>
                                  Assigned: <strong className="text-foreground">{g.assigned_condition_rating || "—"}</strong>
                                </span>
                                {g.return_condition_rating && (
                                  <span>
                                    Return: <strong className="text-foreground">{g.return_condition_rating}</strong>
                                  </span>
                                )}
                                {g.return_condition_details && (
                                  <span className="truncate max-w-xs">· {g.return_condition_details}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {g.damage_assessment_fee > 0 && (
                                <Badge variant="destructive" className="tabular-nums text-xs">
                                  ₦{g.damage_assessment_fee.toLocaleString()}
                                </Badge>
                              )}
                              <Badge variant="secondary" className="capitalize text-xs">
                                {g.status.replace(/_/g, " ")}
                              </Badge>
                              {canIct && g.assignment_id && (
                                <IctGadgetInspectDialog
                                  gadget={g}
                                  exitCaseId={exitCase.id}
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Additional / Untracked Gadgets &amp; Items ({ictChecklist.length})
                      </Label>
                      {canIct && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setIctChecklist([
                              ...ictChecklist,
                              {
                                key: `custom_${Date.now()}`,
                                label: "",
                                status: "returned",
                                notes: "",
                                estimated_cost: 0,
                              },
                            ])
                          }
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" />
                          Add Gadget
                        </Button>
                      )}
                    </div>

                    {ictChecklist.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No additional untracked items added. Use &ldquo;Add Gadget&rdquo; for items like CUG SIM, chargers, or peripherals not in inventory.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {ictChecklist.map((item, idx) => (
                          <div key={item.key} className="grid gap-2 rounded-md border p-2.5 sm:grid-cols-12 sm:items-center">
                            <div className="sm:col-span-4">
                              <Input
                                disabled={!canIct}
                                required
                                placeholder="Gadget / item name (e.g. CUG Line)"
                                className="h-9 text-sm"
                                value={item.label}
                                onChange={(e) => {
                                  const next = [...ictChecklist];
                                  next[idx] = { ...item, label: e.target.value };
                                  setIctChecklist(next);
                                }}
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <Select
                                disabled={!canIct}
                                value={item.status}
                                onValueChange={(v) => {
                                  const next = [...ictChecklist];
                                  next[idx] = { ...item, status: v as ExitAssetStatus };
                                  setIctChecklist(next);
                                }}
                              >
                                <SelectTrigger className="h-9 text-sm">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="returned">Returned (Good)</SelectItem>
                                  <SelectItem value="damaged">Damaged</SelectItem>
                                  <SelectItem value="missing">Missing</SelectItem>
                                  <SelectItem value="pending">Pending</SelectItem>
                                  <SelectItem value="not_applicable">N/A</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="sm:col-span-2">
                              {(item.status === "damaged" || item.status === "missing") && (
                                <Input
                                  type="number"
                                  min={0}
                                  disabled={!canIct}
                                  placeholder="Cost (₦)"
                                  className="h-9 text-sm tabular-nums"
                                  value={item.estimated_cost ?? 0}
                                  onChange={(e) => {
                                    const next = [...ictChecklist];
                                    next[idx] = { ...item, estimated_cost: Number(e.target.value) || 0 };
                                    setIctChecklist(next);
                                  }}
                                />
                              )}
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                disabled={!canIct}
                                placeholder="Condition notes..."
                                className="h-9 text-sm"
                                value={item.notes || ""}
                                onChange={(e) => {
                                  const next = [...ictChecklist];
                                  next[idx] = { ...item, notes: e.target.value };
                                  setIctChecklist(next);
                                }}
                              />
                            </div>
                            <div className="sm:col-span-1 text-right">
                              {canIct && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  aria-label="Remove item"
                                  className="h-9 w-9"
                                  onClick={() => setIctChecklist(ictChecklist.filter((_, i) => i !== idx))}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Textarea
                    rows={2}
                    placeholder="State of the equipment (Comments)..."
                    value={ictComments}
                    onChange={(e) => setIctComments(e.target.value)}
                    disabled={!canIct}
                  />

                  {canIct && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearIctStage(exitCase.id, {
                              decision: "cleared",
                              assets_checklist: ictChecklist,
                              equipment_comments: ictComments,
                            })
                          )
                        }
                      >
                        Clear ICT
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearIctStage(exitCase.id, {
                              decision: "declined",
                              assets_checklist: ictChecklist,
                              equipment_comments: ictComments,
                            })
                          )
                        }
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                  <AuditFooter
                    status={exitCase.ict_status}
                    actorName={exitCase.ict_clearer?.name}
                    jobTitle={exitCase.ict_cleared_job_title}
                    timestamp={exitCase.ict_cleared_at}
                  />
                </CardContent>
              </Card>
              )}

              {/* Finance Clearance */}
              {showFinanceCard && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Finance Clearance</CardTitle>
                    <CardDescription>
                      Auto-pulls approved Staff Loans, Salary Advances, and ICT damaged/missing items.
                    </CardDescription>
                  </div>
                  <StatusPill status={exitCase.finance_status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  {canFinance && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                      <span className="font-semibold text-foreground">Detected Obligations:</span>
                      <Badge variant="outline" className="tabular-nums">
                        Loans: {financeBreakdown.loans}
                      </Badge>
                      <Badge variant="outline" className="tabular-nums">
                        Advances: {financeBreakdown.advances}
                      </Badge>
                      <Badge variant={financeBreakdown.ictDamage > 0 ? "destructive" : "outline"} className="tabular-nums">
                        ICT Damage: {financeBreakdown.ictDamage}
                      </Badge>
                    </div>
                  )}
                  <YesNoToggle
                    label="Outstanding financial obligations?"
                    value={finHasObligations}
                    onChange={setFinHasObligations}
                    disabled={!canFinance}
                  />

                  {finHasObligations && (
                    <div className="space-y-2.5">
                      {finObligations.map((ob, idx) => (
                        <div key={idx} className="grid gap-2 rounded-md border p-2.5 sm:grid-cols-12 sm:items-center">
                          <div className="sm:col-span-2">{sourceBadge(ob.source)}</div>
                          <div className="sm:col-span-4">
                            <Input
                              disabled={!canFinance}
                              value={ob.description}
                              placeholder="Obligation description..."
                              className="h-9 text-sm"
                              onChange={(e) => {
                                const next = [...finObligations];
                                next[idx] = { ...ob, description: e.target.value };
                                setFinObligations(next);
                              }}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              type="number"
                              min={0}
                              disabled={!canFinance}
                              className="h-9 text-sm tabular-nums"
                              value={ob.amount}
                              onChange={(e) => {
                                const next = [...finObligations];
                                next[idx] = { ...ob, amount: Number(e.target.value) || 0 };
                                setFinObligations(next);
                              }}
                            />
                          </div>
                          <div className="flex items-center gap-2 sm:col-span-2">
                            <Checkbox
                              disabled={!canFinance}
                              checked={Boolean(ob.settled)}
                              onCheckedChange={(checked) => {
                                const next = [...finObligations];
                                next[idx] = { ...ob, settled: Boolean(checked) };
                                setFinObligations(next);
                              }}
                            />
                            <span className="text-xs">Settled</span>
                          </div>
                          <div className="sm:col-span-1 text-right">
                            {canFinance && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label="Remove item"
                                className="h-9 w-9"
                                onClick={() => setFinObligations(finObligations.filter((_, i) => i !== idx))}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
                        <div className="flex flex-wrap gap-4 tabular-nums">
                          <span>
                            Total: <strong className="text-foreground">₦{financeTotals.total.toLocaleString()}</strong>
                          </span>
                          <span>
                            Unsettled:{" "}
                            <strong className={financeTotals.unsettled > 0 ? "text-destructive" : "text-foreground"}>
                              ₦{financeTotals.unsettled.toLocaleString()}
                            </strong>
                          </span>
                        </div>
                        {canFinance && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setFinObligations([
                                ...finObligations,
                                { source: "manual", description: "", amount: 0, settled: false },
                              ])
                            }
                          >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Add Obligation
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  <Textarea
                    rows={2}
                    placeholder="Finance remarks..."
                    value={finNotes}
                    onChange={(e) => setFinNotes(e.target.value)}
                    disabled={!canFinance}
                  />

                  {canFinance && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearFinanceStage(exitCase.id, {
                              decision: "cleared",
                              has_obligations: finHasObligations,
                              obligations: finObligations,
                              notes: finNotes,
                            })
                          )
                        }
                      >
                        Clear Finance
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() =>
                          handleAction(() =>
                            clearFinanceStage(exitCase.id, {
                              decision: "declined",
                              has_obligations: finHasObligations,
                              obligations: finObligations,
                              notes: finNotes,
                            })
                          )
                        }
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                  <AuditFooter
                    status={exitCase.finance_status}
                    actorName={exitCase.finance_clearer?.name}
                    jobTitle={exitCase.finance_cleared_job_title}
                    timestamp={exitCase.finance_cleared_at}
                  />
                </CardContent>
              </Card>
              )}

              {/* HR / Admin Final Clearance */}
              {showHrCard && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">HR / Admin Final Clearance</CardTitle>
                    <CardDescription>
                      Final gate after Department, ICT, and Finance sign-offs. Completing emails the signed copy to personal email.
                    </CardDescription>
                  </div>
                  <StatusPill status={exitCase.hr_status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  {prereqsPending.length > 0 ? (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Awaiting clearance from: <strong>{prereqsPending.join(", ")}</strong>.
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>All prerequisite department clearances are complete. Ready for final HR sign-off.</span>
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {hrChecklist.map((item, idx) => (
                      <div key={item.key} className="flex items-center justify-between gap-2 rounded-md border p-2.5">
                        <span className="text-sm font-medium">{item.label}</span>
                        <Select
                          disabled={!canHr}
                          value={item.status}
                          onValueChange={(v) => {
                            const next = [...hrChecklist];
                            next[idx] = { ...item, status: v as ExitAssetStatus };
                            setHrChecklist(next);
                          }}
                        >
                          <SelectTrigger className="h-9 w-36 text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="returned">Returned</SelectItem>
                            <SelectItem value="damaged">Damaged</SelectItem>
                            <SelectItem value="missing">Missing</SelectItem>
                            <SelectItem value="not_applicable">N/A</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>

                  <Textarea
                    rows={2}
                    placeholder="Final Comment By HR/Admin..."
                    value={hrComment}
                    onChange={(e) => setHrComment(e.target.value)}
                    disabled={!canHr}
                  />

                  {canHr && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap gap-4 text-xs">
                        {prereqsPending.length > 0 && (
                          <label className="flex cursor-pointer items-center gap-2">
                            <Checkbox checked={overridePending} onCheckedChange={(v) => setOverridePending(Boolean(v))} />
                            <span>Override pending prerequisite clearances</span>
                          </label>
                        )}
                        <label className="flex cursor-pointer items-center gap-2">
                          <Checkbox checked={deactivateUser} onCheckedChange={(v) => setDeactivateUser(Boolean(v))} />
                          <span>Deactivate portal account immediately upon completion</span>
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(() =>
                              clearHrStage(exitCase.id, {
                                decision: "cleared",
                                assets_checklist: hrChecklist,
                                final_comment: hrComment,
                                override_pending: overridePending,
                                deactivate_user: deactivateUser,
                              })
                            )
                          }
                        >
                          {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                          Complete Final HR Clearance
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={isPending}
                          onClick={() =>
                            handleAction(() =>
                              clearHrStage(exitCase.id, {
                                decision: "declined",
                                assets_checklist: hrChecklist,
                                final_comment: hrComment,
                              })
                            )
                          }
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  )}
                  <AuditFooter
                    status={exitCase.hr_status}
                    actorName={exitCase.hr_clearer?.name}
                    jobTitle={exitCase.hr_cleared_post}
                    timestamp={exitCase.hr_cleared_at}
                  />
                </CardContent>
              </Card>
              )}
            </TabsContent>

            {canViewInterview && (
              <TabsContent value="interview" className="mt-4">
                <Card>
                  <CardHeader className="flex flex-row items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">Exit Interview Responses (Confidential)</CardTitle>
                      <CardDescription>
                        Submitted by {exitCase.user?.name} — restricted to HR and Executive Management.
                      </CardDescription>
                    </div>
                    <StatusPill status={exitCase.interview_status} />
                  </CardHeader>
                  <CardContent className="space-y-5 text-sm">
                    {exitCase.interview_status === "pending" ? (
                      <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                        The employee has not submitted their exit interview questionnaire yet.
                      </div>
                    ) : (
                      <div className="space-y-4 max-w-prose">
                        <div>
                          <div className="text-xs font-medium text-muted-foreground">Reasons for Leaving</div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {(exitCase.reasons_for_leaving || []).length > 0 ? (
                              exitCase.reasons_for_leaving.map((r) => (
                                <Badge key={r} variant="secondary">{r}</Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {exitCase.other_reason_details && (
                              <span className="text-xs text-muted-foreground">({exitCase.other_reason_details})</span>
                            )}
                          </div>
                        </div>

                        {[
                          { q: "1. Primary reasons for leaving", a: exitCase.interview_answers?.q1_primary_reasons },
                          {
                            q: `2. Satisfying aspect (${exitCase.interview_answers?.q2_satisfying_aspect || "—"})`,
                            a: exitCase.interview_answers?.q2_details,
                          },
                          {
                            q: "3. Three most frustrating things",
                            a: (exitCase.interview_answers?.q3_frustrations || []).filter(Boolean).join(" · "),
                          },
                          { q: "4. Policies/procedures that made work difficult", a: exitCase.interview_answers?.q4_policies_difficult },
                          { q: "5. Support from Line Manager/Supervisor", a: exitCase.interview_answers?.q5_supervisor_support },
                          { q: "6. Consider returning to Aspom", a: exitCase.interview_answers?.q6_consider_returning },
                          { q: "7. Recommend Aspom to a friend", a: exitCase.interview_answers?.q7_recommend_friend },
                          { q: "8. Anything Aspom could have done to prevent leaving", a: exitCase.interview_answers?.q8_prevent_leaving },
                          { q: "9. How to improve the role", a: exitCase.interview_answers?.q9_improve_role },
                          { q: "Employee Comments", a: exitCase.employee_comments },
                        ].map((item) => (
                          <div key={item.q} className="space-y-1">
                            <div className="text-xs font-medium text-muted-foreground">{item.q}</div>
                            <p className="text-sm leading-relaxed">{item.a || "—"}</p>
                          </div>
                        ))}

                        {exitCase.employee_signed_at && (
                          <p className="text-xs text-muted-foreground">
                            Employee signed on {formatSafeDate(exitCase.employee_signed_at, true)}
                          </p>
                        )}
                      </div>
                    )}

                    <Separator />

                    <div className="space-y-2.5">
                      <Label>Interviewer&apos;s Comments &amp; Sign-Off</Label>
                      <Textarea
                        rows={3}
                        value={interviewerComments}
                        onChange={(e) => setInterviewerComments(e.target.value)}
                        placeholder="Record interviewer observations..."
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleAction(() => reviewExitInterview(exitCase.id, interviewerComments))}
                        >
                          Save &amp; Sign Off Interview
                        </Button>
                        {exitCase.interviewer_signed_at && (
                          <span className="text-xs text-muted-foreground">
                            Signed by {exitCase.interviewer?.name || "HR"} on {formatSafeDate(exitCase.interviewer_signed_at, true)}
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            )}
          </Tabs>
        </div>

        {/* Sticky Right Rail */}
        <div className="space-y-5 lg:col-span-4">
          <div className="space-y-5 lg:sticky lg:top-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Clearance Readiness</CardTitle>
                <CardDescription className="tabular-nums">
                  {clearedCount} of 4 stages cleared
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${(clearedCount / 4) * 100}%` }}
                  />
                </div>
                <div className="divide-y">
                  {stageSummary.map((stage) => (
                    <div key={stage.key} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span className="font-medium">{stage.label}</span>
                      <StatusPill status={stage.status} />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Employee &amp; Exit Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(isFullOversight
                  ? [
                      { label: "Employment Date", value: formatSafeDate(exitCase.user?.date_joined) },
                      { label: "Exit Date", value: formatSafeDate(exitCase.exit_date) },
                      {
                        label: "Notice Type",
                        value: String(exitCase.notice_type || "—").replace(/_/g, " "),
                        capitalize: true,
                      },
                      {
                        label: "Exit Category / Type",
                        value: `${exitCase.exit_category} · ${exitCase.exit_type.replace(/_/g, " ")}`,
                        capitalize: true,
                      },
                      { label: "Work Email", value: exitCase.user?.email || "—" },
                      {
                        label: "Personal Email",
                        value: exitCase.personal_email_snapshot || exitCase.user?.personal_email || "Not provided",
                      },
                      {
                        label: "Phone",
                        value: exitCase.phone_numbers || exitCase.user?.mobile_phone || exitCase.user?.phone || "—",
                      },
                      { label: "Contact Address", value: exitCase.contact_address || "—" },
                    ]
                  : [
                      { label: "Department", value: exitCase.user?.department || "—" },
                      { label: "Exit Date", value: formatSafeDate(exitCase.exit_date) },
                      { label: "Work Email", value: exitCase.user?.email || "—" },
                      {
                        label: "Phone",
                        value: exitCase.phone_numbers || exitCase.user?.mobile_phone || exitCase.user?.phone || "—",
                      },
                    ]
                ).map((row) => (
                  <div key={row.label} className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">{row.label}</span>
                    <span className={`text-sm font-medium break-words ${row.capitalize ? "capitalize" : ""}`}>
                      {row.value}
                    </span>
                  </div>
                ))}

                {exitCase.clearance_emailed_to && (
                  <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Emailed to <strong>{exitCase.clearance_emailed_to}</strong>
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
