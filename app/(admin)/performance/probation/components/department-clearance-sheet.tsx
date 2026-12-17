"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  UserMinus,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { clearDepartmentStage, type ExitCase } from "@/lib/api/exit-cases";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy, h:mm a");
}

function formatEnumLabel(value?: string | null) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function StageChip({ label, status }: { label: string; status: string }) {
  if (status === "cleared") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        {label}: Cleared
      </span>
    );
  }
  if (status === "declined") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        <XCircle className="size-3" aria-hidden="true" />
        {label}: Declined
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {label}: Pending
    </span>
  );
}

interface DepartmentClearanceSheetProps {
  exitCase: ExitCase | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (updated: ExitCase) => void;
}

export function DepartmentClearanceSheet({
  exitCase,
  open,
  onOpenChange,
  onUpdated,
}: DepartmentClearanceSheetProps) {
  const [decision, setDecision] = useState<"cleared" | "declined">("cleared");
  const [tasksHandedOver, setTasksHandedOver] = useState(true);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && exitCase) {
      setDecision(exitCase.department_status === "declined" ? "declined" : "cleared");
      setTasksHandedOver(exitCase.department_tasks_handed_over ?? true);
      setNotes(exitCase.department_notes ?? "");
    }
  }, [open, exitCase]);

  if (!exitCase) return null;

  const emp = exitCase.user;
  const isEditable = exitCase.status === "in_progress";
  const requiresNotes = decision === "declined" || !tasksHandedOver;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!exitCase || !isEditable) return;

    if (requiresNotes && !notes.trim()) {
      toast.error(
        decision === "declined"
          ? "Please explain why department clearance is being declined."
          : "Please note what handover tasks are still pending.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await clearDepartmentStage(exitCase.id, {
        decision,
        tasks_handed_over: tasksHandedOver,
        notes: notes.trim() || null,
      });

      if (result.error || !result.data) {
        toast.error(result.error || "Failed to update department clearance.");
        return;
      }

      toast.success(
        decision === "cleared"
          ? `Department clearance approved for ${emp?.name || "staff member"}.`
          : `Department clearance marked as declined for ${emp?.name || "staff member"}.`,
      );
      onUpdated(result.data);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <UserMinus className="size-5 text-primary" aria-hidden="true" />
            Department Exit Clearance
          </SheetTitle>
          <SheetDescription>
            Verify handover of departmental tasks and sign off on exit clearance.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-6">
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold">
                  {emp?.name || "Staff Member"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[emp?.job_title || emp?.role, emp?.staff_id, emp?.department]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Badge
                variant={
                  exitCase.department_status === "cleared"
                    ? "default"
                    : exitCase.department_status === "declined"
                      ? "destructive"
                      : "secondary"
                }
                className={
                  exitCase.department_status === "cleared"
                    ? "bg-emerald-600 text-white hover:bg-emerald-600"
                    : undefined
                }
              >
                {exitCase.department_status === "cleared"
                  ? "Cleared"
                  : exitCase.department_status === "declined"
                    ? "Declined"
                    : "Pending"}
              </Badge>
            </div>

            <dl className="grid grid-cols-2 gap-3 border-t pt-3 text-xs">
              <div>
                <dt className="text-muted-foreground">Exit Type</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {formatEnumLabel(exitCase.exit_type)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Exit Date</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {formatDate(exitCase.exit_date)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Notice Period</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {formatEnumLabel(exitCase.notice_type)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Initiated</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {formatDate(exitCase.submitted_at || exitCase.created_at)}
                </dd>
              </div>
            </dl>

            {exitCase.resignation_note && (
              <div className="border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">
                  Resignation / Exit Note
                </p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                  {exitCase.resignation_note}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Overall Clearance Progress
            </p>
            <div className="flex flex-wrap gap-1.5">
              <StageChip label="Department" status={exitCase.department_status} />
              <StageChip label="ICT" status={exitCase.ict_status} />
              <StageChip label="Finance" status={exitCase.finance_status} />
              <StageChip label="HR Final" status={exitCase.hr_status} />
            </div>
          </div>

          {exitCase.department_cleared_at && (
            <div className="rounded-lg border bg-card p-3 text-xs text-muted-foreground">
              Last updated by{" "}
              <span className="font-medium text-foreground">
                {exitCase.department_clearer?.name || "Supervisor"}
              </span>
              {exitCase.department_cleared_job_title
                ? ` (${exitCase.department_cleared_job_title})`
                : ""}{" "}
              on {formatDateTime(exitCase.department_cleared_at)}.
            </div>
          )}

          <Separator />

          {isEditable ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center justify-between gap-4 rounded-lg border p-3.5">
                <div className="space-y-0.5">
                  <Label htmlFor="dept-tasks-handed-over" className="text-sm font-medium">
                    Tasks &amp; files handed over
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Confirm all active work, client files, and responsibilities have been transferred.
                  </p>
                </div>
                <Switch
                  id="dept-tasks-handed-over"
                  checked={tasksHandedOver}
                  onCheckedChange={setTasksHandedOver}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">Department Clearance Decision</Label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDecision("cleared")}
                    disabled={submitting}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      decision === "cleared"
                        ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "bg-card text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    Cleared
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision("declined")}
                    disabled={submitting}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      decision === "declined"
                        ? "border-destructive bg-destructive/10 text-destructive"
                        : "bg-card text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    <XCircle className="size-4" aria-hidden="true" />
                    Declined
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dept-clearance-notes">
                  Department Notes {requiresNotes ? "(Required)" : "(Optional)"}
                </Label>
                <Textarea
                  id="dept-clearance-notes"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    decision === "declined"
                      ? "State what needs to be resolved or handed over before clearance..."
                      : "Record handover recipient, pending items, or sign-off notes..."
                  }
                  required={requiresNotes}
                  disabled={submitting}
                />
              </div>

              <SheetFooter className="px-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={decision === "declined" ? "destructive" : "default"}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="mr-1.5 size-4" aria-hidden="true" />
                      {decision === "cleared" ? "Approve Clearance" : "Record Decline"}
                    </>
                  )}
                </Button>
              </SheetFooter>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border p-3.5 text-xs space-y-1.5">
                <p className="font-medium text-foreground">
                  Tasks Handed Over:{" "}
                  {exitCase.department_tasks_handed_over === true
                    ? "Yes"
                    : exitCase.department_tasks_handed_over === false
                      ? "No"
                      : "—"}
                </p>
                <p className="text-muted-foreground">
                  Notes: {exitCase.department_notes || "No notes recorded."}
                </p>
              </div>
              <SheetFooter className="px-0">
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              </SheetFooter>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
