"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import {
  batchDecideRecruitmentStages,
  type BatchDecisionResult,
} from "@/lib/api/recruitment-pipeline";
import type { RecruitmentCandidate } from "@/lib/types/recruitment";

type BatchAction = "advance" | "skip" | "hold" | "resume" | "reject";

const ACTION_LABELS: Record<BatchAction, string> = {
  advance: "Move to next stage",
  skip: "Skip current stage by exception",
  hold: "Place on hold",
  resume: "Resume held applicants",
  reject: "Reject applicants",
};

export function BatchPipelineActionDialog({
  roleId,
  selectedApplicants,
  open,
  onOpenChange,
  onCompleted,
}: {
  roleId: string;
  selectedApplicants: RecruitmentCandidate[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}) {
  const router = useRouter();
  const [action, setAction] = useState<BatchAction>("advance");
  const [reason, setReason] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<BatchDecisionResult | null>(null);

  const needsReason = ["skip", "hold", "reject"].includes(action);
  const needsFollowUp = action === "hold";

  function handleOpenChange(next: boolean) {
    if (busy) return;
    onOpenChange(next);
    if (!next) {
      setAction("advance");
      setReason("");
      setFollowUpDate("");
      setError("");
      setSummary(null);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !selectedApplicants.length) return;
    if (needsReason && reason.trim().length < 3) {
      setError("Enter a reason (at least 3 characters).");
      return;
    }
    if (needsFollowUp && !followUpDate) {
      setError("Select a follow-up date.");
      return;
    }

    setBusy(true);
    setError("");
    setSummary(null);
    try {
      const result = await batchDecideRecruitmentStages(roleId, {
        candidate_ids: selectedApplicants.map((c) => c.id),
        action,
        reason: reason.trim() || undefined,
        follow_up_date: needsFollowUp ? followUpDate : undefined,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setSummary(result.data);
      if (result.data.succeeded > 0) {
        toast.success(
          `Updated ${result.data.succeeded} applicant${result.data.succeeded === 1 ? "" : "s"}`,
        );
        router.refresh();
        if (result.data.failed === 0) {
          onCompleted();
          handleOpenChange(false);
        }
      }
    } catch {
      setError("Batch action could not be completed. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Batch action ({selectedApplicants.length} applicant
            {selectedApplicants.length === 1 ? "" : "s"})
          </DialogTitle>
          <DialogDescription>
            Apply a pipeline decision to the selected applicants. Each change is recorded in their audit history.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="batch-pipeline-action">Action</Label>
            <Select
              value={action}
              disabled={busy}
              onValueChange={(value) => {
                setAction(value as BatchAction);
                setError("");
              }}
            >
              <SelectTrigger id="batch-pipeline-action" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(ACTION_LABELS) as Array<[BatchAction, string]>).map(
                  ([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>

          {action !== "resume" && (
            <div className="space-y-1.5">
              <Label htmlFor="batch-pipeline-reason">
                {needsReason ? "Reason" : "Note (optional — used if advancing without a score)"}
              </Label>
              <Textarea
                id="batch-pipeline-reason"
                rows={3}
                required={needsReason}
                minLength={needsReason ? 3 : undefined}
                maxLength={2000}
                disabled={busy}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError("");
                }}
                placeholder={
                  action === "advance"
                    ? "Optional HR note or exception reason..."
                    : "Record the reason for this decision..."
                }
              />
            </div>
          )}

          {needsFollowUp && (
            <div className="space-y-1.5">
              <Label htmlFor="batch-follow-up-date">Follow-up date</Label>
              <Input
                id="batch-follow-up-date"
                type="date"
                required
                disabled={busy}
                value={followUpDate}
                onChange={(e) => {
                  setFollowUpDate(e.target.value);
                  setError("");
                }}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {summary && (
            <div className="space-y-2 rounded-md border p-3 text-xs">
              <p className="font-medium">
                {summary.succeeded} succeeded · {summary.failed} skipped/failed
              </p>
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {summary.results.map((item) => (
                  <li key={item.candidate_id} className="flex items-start gap-2">
                    {item.status === "succeeded" ? (
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                    )}
                    <span>
                      <strong>{item.name}:</strong>{" "}
                      {item.status === "succeeded" ? "Updated" : item.error}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => handleOpenChange(false)}
            >
              {summary ? "Close" : "Cancel"}
            </Button>
            <Button
              type="submit"
              variant={action === "reject" ? "destructive" : "default"}
              disabled={busy || !selectedApplicants.length}
            >
              {busy && <Loader2 className="animate-spin" />}
              Apply to {selectedApplicants.length}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
