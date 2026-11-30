"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  FileText,
  History,
  Loader2,
  Plus,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@/components/ui/timeline";
import {
  confirmEmployee,
  getUserProbationHistory,
  initiateProbationEvaluation,
  type ProbationRecord,
  type UserProbationSummary,
} from "@/lib/api/probation";
import { getInitials } from "@/lib/utils";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function confirmationBadge(status: string) {
  switch (status) {
    case "confirmed":
      return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Confirmed</Badge>;
    case "extended":
      return (
        <Badge
          variant="secondary"
          className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          Extended
        </Badge>
      );
    default:
      return <Badge variant="outline">On Probation</Badge>;
  }
}

function getTimelineActiveStep(
  records: ProbationRecord[],
  confirmationStatus: UserProbationSummary["confirmation_status"],
): number {
  if (records.length === 0) return 1;
  if (
    confirmationStatus === "confirmed" ||
    records.every((rec) => rec.status === "passed")
  ) {
    return records.length + 1;
  }
  const firstPendingIdx = records.findIndex((rec) => rec.status !== "passed");
  return firstPendingIdx === -1 ? records.length + 1 : firstPendingIdx + 1;
}

interface StaffProbationHistorySheetProps {
  userId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReviewRecord: (record: ProbationRecord) => void;
  onCreateCustom: (userId: string) => void;
  onChanged: () => void;
  refreshKey?: number;
}

export function StaffProbationHistorySheet({
  userId,
  open,
  onOpenChange,
  onReviewRecord,
  onCreateCustom,
  onChanged,
  refreshKey = 0,
}: StaffProbationHistorySheetProps) {
  const router = useRouter();
  const [summary, setSummary] = useState<UserProbationSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [startingEvalId, setStartingEvalId] = useState<string | null>(null);

  async function handleOpenEvaluation(rec: ProbationRecord) {
    if (rec.evaluation?.id) {
      onOpenChange(false);
      router.push(`/hr/probation/evaluations/${rec.evaluation.id}`);
      return;
    }
    setStartingEvalId(rec.id);
    try {
      const ev = await initiateProbationEvaluation(rec.id);
      onOpenChange(false);
      router.push(`/hr/probation/evaluations/${ev.id}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to start evaluation.",
      );
      setStartingEvalId(null);
    }
  }

  const loadHistory = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const data = await getUserProbationHistory(userId);
      setSummary(data);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load probation history.",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (open && userId) {
      loadHistory();
    }
  }, [open, userId, refreshKey, loadHistory]);

  async function handleConfirmNow() {
    if (!summary) return;
    setConfirming(true);
    try {
      await confirmEmployee(summary.user.id, "Confirmed directly by HR.");
      toast.success(`${summary.user.name} marked as confirmed.`);
      await loadHistory();
      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to confirm staff member.",
      );
    } finally {
      setConfirming(false);
    }
  }

  const activeStep = summary
    ? getTimelineActiveStep(summary.standard_records, summary.confirmation_status)
    : 1;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Staff Probation History
          </SheetTitle>
          <SheetDescription>
            Milestones, custom probation periods, and full audit trail.
          </SheetDescription>
        </SheetHeader>

        {loading && !summary ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading probation history...
          </div>
        ) : summary ? (
          <div className="space-y-6 px-4 pb-8">
            <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/30 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="h-11 w-11">
                  <AvatarImage src={summary.user.image_url || undefined} />
                  <AvatarFallback>{getInitials(summary.user.name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{summary.user.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {summary.user.staff_id}
                    {summary.user.department ? ` · ${summary.user.department}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Joined: {formatDate(summary.date_joined)}
                    {summary.confirmed_at
                      ? ` · Confirmed: ${formatDate(summary.confirmed_at)}`
                      : ""}
                  </p>
                </div>
              </div>
              {confirmationBadge(summary.confirmation_status)}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onCreateCustom(summary.user.id)}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Put on Custom Probation
              </Button>
              {summary.can_confirm && (
                <Button
                  size="sm"
                  onClick={handleConfirmNow}
                  disabled={confirming}
                >
                  {confirming ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="mr-1.5 h-4 w-4" />
                  )}
                  Mark Confirmed Now
                </Button>
              )}
            </div>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">
                Standard Milestones (1m → 3m → 6m → 1yr)
              </h3>
              {summary.standard_records.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No standard milestones recorded (ensure a Date Joined is set on this staff profile).
                </p>
              ) : (
                <Timeline value={activeStep} className="pl-2">
                  {summary.standard_records.map((rec, idx) => {
                    const step = idx + 1;
                    const isCompleted = rec.status === "passed";
                    const isCurrent = step === activeStep && !isCompleted;

                    return (
                      <TimelineItem key={rec.id} step={step} className="not-last:pb-6">
                        <TimelineIndicator>
                          {isCompleted && <Check className="size-3.5" />}
                        </TimelineIndicator>
                        {idx < summary.standard_records.length - 1 && (
                          <TimelineSeparator />
                        )}
                        <TimelineHeader>
                          <TimelineDate>
                            {rec.status === "passed" && rec.reviewed_at
                              ? `Completed ${formatDate(rec.reviewed_at)} (Due ${formatDate(rec.end_date)})`
                              : `Due ${formatDate(rec.end_date)}`}
                            {rec.original_end_date
                              ? ` · Extended from ${formatDate(rec.original_end_date)}`
                              : ""}
                          </TimelineDate>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <TimelineTitle>{rec.title}</TimelineTitle>
                            <div className="flex items-center gap-1.5">
                              {isCompleted ? (
                                <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                                  Passed
                                </Badge>
                              ) : rec.status === "failed" ? (
                                <Badge variant="destructive">Failed</Badge>
                              ) : isCurrent ? (
                                <>
                                  <Badge>Current</Badge>
                                  {rec.urgency === "overdue" && (
                                    <Badge variant="destructive">Overdue</Badge>
                                  )}
                                  {rec.status === "extended" && (
                                    <Badge
                                      variant="secondary"
                                      className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                                    >
                                      Extended
                                    </Badge>
                                  )}
                                </>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground">
                                  Incoming
                                </Badge>
                              )}
                            </div>
                          </div>
                        </TimelineHeader>

                        <TimelineContent className="space-y-2">
                          {rec.outcome_notes ? (
                            <p className="text-xs text-foreground/80">
                              Note: {rec.outcome_notes}
                            </p>
                          ) : rec.is_open && rec.days_remaining !== null ? (
                            <p className="text-xs">
                              {rec.days_remaining < 0
                                ? `Overdue by ${Math.abs(rec.days_remaining)} day(s)`
                                : rec.days_remaining === 0
                                  ? "Due today"
                                  : rec.is_reached
                                    ? "Eligible for review"
                                    : `Incoming in ${rec.days_remaining} day(s)`}
                            </p>
                          ) : null}

                          <div className="flex flex-wrap items-center gap-2">
                            {rec.is_open && rec.is_reached && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onReviewRecord(rec)}
                              >
                                Review
                              </Button>
                            )}
                            {rec.evaluation ? (
                              <Button size="sm" variant="outline" asChild>
                                <Link
                                  href={`/hr/probation/evaluations/${rec.evaluation.id}`}
                                  onClick={() => onOpenChange(false)}
                                >
                                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                                  {rec.evaluation.status === "pending_hr"
                                    ? `HR Review (${rec.evaluation.total_score ?? 0}/50)`
                                    : rec.evaluation.status === "completed"
                                      ? `Evaluation (${rec.evaluation.total_score ?? 0}/50)`
                                      : "Open Evaluation"}
                                </Link>
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={startingEvalId === rec.id}
                                onClick={() => handleOpenEvaluation(rec)}
                              >
                                {startingEvalId === rec.id ? (
                                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                                )}
                                Start Evaluation
                              </Button>
                            )}
                          </div>
                        </TimelineContent>
                      </TimelineItem>
                    );
                  })}
                </Timeline>
              )}
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Custom Probation Periods</h3>
              {summary.custom_records.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No custom probation periods recorded for this staff member.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {summary.custom_records.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex items-start justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5">
                          {rec.status === "passed" ? (
                            <Check className="h-4 w-4 text-emerald-600" />
                          ) : rec.status === "failed" ? (
                            <XCircle className="h-4 w-4 text-destructive" />
                          ) : rec.urgency === "overdue" ? (
                            <AlertTriangle className="h-4 w-4 text-destructive" />
                          ) : (
                            <CalendarClock className="h-4 w-4 text-amber-600" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-medium">{rec.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(rec.start_date)} – {formatDate(rec.end_date)}
                          </p>
                          {rec.reason && (
                            <p className="text-xs text-muted-foreground">{rec.reason}</p>
                          )}
                          {rec.outcome_notes && (
                            <p className="text-xs text-muted-foreground">
                              Outcome: {rec.outcome_notes}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Badge variant={rec.status === "passed" ? "default" : "outline"}>
                          {rec.status}
                        </Badge>
                        {rec.is_open && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onReviewRecord(rec)}
                          >
                            Review
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={startingEvalId === rec.id}
                          onClick={() => handleOpenEvaluation(rec)}
                        >
                          {startingEvalId === rec.id ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileText className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {rec.evaluation ? "Form" : "Evaluate"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <Separator />

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Activity Timeline</h3>
              {summary.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No history events yet.</p>
              ) : (
                <ol className="space-y-3 border-l pl-4">
                  {summary.history.map((event) => (
                    <li key={event.id} className="space-y-0.5">
                      <p className="text-sm font-medium">{event.summary}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(event.created_at), "d MMM yyyy, h:mm a")}
                        {event.actor ? ` · by ${event.actor.name}` : " · Automated"}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
