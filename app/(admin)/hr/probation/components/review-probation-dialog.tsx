"use client";

import { useEffect, useState } from "react";
import { addDays, format } from "date-fns";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { reviewProbationRecord, type ProbationRecord } from "@/lib/api/probation";

type ReviewAction = "pass" | "extend" | "fail" | "cancel";

interface ReviewProbationDialogProps {
  record: ProbationRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReviewed: () => void;
}

export function ReviewProbationDialog({
  record,
  open,
  onOpenChange,
  onReviewed,
}: ReviewProbationDialogProps) {
  const [action, setAction] = useState<ReviewAction>("pass");
  const [newEndDate, setNewEndDate] = useState("");
  const [outcomeNotes, setOutcomeNotes] = useState("");
  const [notifyStaff, setNotifyStaff] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && record) {
      setAction("pass");
      const currentEnd = new Date(`${record.end_date}T00:00:00`);
      const suggestedNext = Number.isNaN(currentEnd.getTime())
        ? format(addDays(new Date(), 14), "yyyy-MM-dd")
        : format(addDays(currentEnd, 14), "yyyy-MM-dd");
      setNewEndDate(suggestedNext);
      setOutcomeNotes("");
      setNotifyStaff(true);
    }
  }, [open, record]);

  if (!record) return null;

  const minExtendedDate = (() => {
    const parsed = new Date(`${record.end_date}T00:00:00`);
    return Number.isNaN(parsed.getTime())
      ? undefined
      : format(addDays(parsed, 1), "yyyy-MM-dd");
  })();

  const isSixMonthConfirmation = record.stage === "6_months";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!record) return;

    if (action === "extend") {
      if (!newEndDate || (minExtendedDate && newEndDate < minExtendedDate)) {
        toast.error("Select a new end date after the current due date.");
        return;
      }
      if (!outcomeNotes.trim()) {
        toast.error("Please provide a reason for extending this probation.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await reviewProbationRecord(record.id, {
        action,
        outcome_notes: outcomeNotes.trim() || undefined,
        new_end_date: action === "extend" ? newEndDate : undefined,
        notify_staff: notifyStaff,
      });
      toast.success("Probation review saved.");
      onOpenChange(false);
      onReviewed();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save probation review.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Log Probation Review</DialogTitle>
          <DialogDescription>
            {record.user?.name || "Staff member"} &middot; {record.title} (Due{" "}
            {format(new Date(`${record.end_date}T00:00:00`), "d MMM yyyy")})
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="probation-review-action">Outcome Decision</Label>
            <Select
              value={action}
              onValueChange={(v) => setAction(v as ReviewAction)}
              disabled={submitting}
            >
              <SelectTrigger id="probation-review-action">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pass">
                  {isSixMonthConfirmation ? "Pass & Confirm Employment" : "Pass / Approve"}
                </SelectItem>
                <SelectItem value="extend">Extend Probation Period</SelectItem>
                <SelectItem value="fail">Failed / Not Met</SelectItem>
                <SelectItem value="cancel">Cancel Record</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isSixMonthConfirmation && action === "pass" && (
            <Alert className="border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle>6-Month Confirmation Gate</AlertTitle>
              <AlertDescription>
                Passing this milestone will officially mark{" "}
                <strong>{record.user?.name || "this staff member"}</strong> as{" "}
                <strong>Confirmed</strong>.
              </AlertDescription>
            </Alert>
          )}

          {action === "extend" && (
            <div className="space-y-1.5">
              <Label htmlFor="probation-new-end-date">New End Date</Label>
              <Input
                id="probation-new-end-date"
                type="date"
                value={newEndDate}
                min={minExtendedDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                required
                disabled={submitting}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="probation-outcome-notes">
              Outcome Notes {action === "extend" ? "(Required)" : "(Optional)"}
            </Label>
            <Textarea
              id="probation-outcome-notes"
              placeholder={
                action === "extend"
                  ? "Explain why the probation period is being extended..."
                  : "Record review summary, feedback, or HR decision notes..."
              }
              value={outcomeNotes}
              onChange={(e) => setOutcomeNotes(e.target.value)}
              rows={3}
              required={action === "extend"}
              disabled={submitting}
            />
          </div>

          {isSixMonthConfirmation && action === "pass" && (
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="probation-confirm-notify" className="text-sm font-medium">
                  Notify staff member
                </Label>
                <p className="text-xs text-muted-foreground">
                  Send a confirmation email & push notification.
                </p>
              </div>
              <Switch
                id="probation-confirm-notify"
                checked={notifyStaff}
                onCheckedChange={setNotifyStaff}
                disabled={submitting}
              />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Close
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Outcome"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
