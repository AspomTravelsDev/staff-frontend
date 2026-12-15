"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  gradeInterviewTestSession,
  resendInterviewTestInvite,
} from "@/lib/api/interview-test";
import type { InterviewTestSession } from "@/lib/types/interview-test";

export function interviewTestStatusBadge(status: InterviewTestSession["status"]) {
  switch (status) {
    case "invited":
      return <Badge variant="secondary">Invited</Badge>;
    case "reading":
      return (
        <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-500/30">
          Reading
        </Badge>
      );
    case "in_progress":
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/30">
          In progress
        </Badge>
      );
    case "submitted":
      return (
        <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-500/30">
          Awaiting grading
        </Badge>
      );
    case "graded":
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30">
          Graded
        </Badge>
      );
    case "expired":
      return <Badge variant="destructive">Expired</Badge>;
  }
}

export function GradeInterviewTestSheet({
  session,
  open,
  onOpenChange,
  onUpdated,
}: {
  session: InterviewTestSession | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (session: InterviewTestSession) => void;
}) {
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({});
  const [graderNotes, setGraderNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    const initial: Record<string, { score: string; feedback: string }> = {};
    for (const q of session.template_snapshot?.written_questions ?? []) {
      const existing = session.written_grades?.[q.id];
      initial[q.id] = {
        score: existing?.score !== undefined ? String(existing.score) : "",
        feedback: existing?.feedback ?? "",
      };
    }
    setGrades(initial);
    setGraderNotes(session.grader_notes ?? "");
    setError("");
  }, [session]);

  if (!session) return null;

  const mcqs = session.template_snapshot?.mcq_questions ?? [];
  const written = session.template_snapshot?.written_questions ?? [];
  const canGrade = session.status === "submitted" || session.status === "graded";
  const canResend = !["submitted", "graded"].includes(session.status);

  // Live score calculation as HR types written scores
  const mcqScore = session.mcq_score ?? 0;
  const mcqMax = session.mcq_max_score ?? 0;
  const liveWrittenMax = written.reduce((acc, q) => acc + Number(q.max_points ?? 0), 0);
  const allWrittenEntered =
    written.length === 0 ||
    written.every(
      (q) => grades[q.id]?.score !== "" && !Number.isNaN(Number(grades[q.id]?.score)),
    );
  const liveWrittenScore = allWrittenEntered
    ? written.reduce((acc, q) => acc + Number(grades[q.id]?.score ?? 0), 0)
    : session.written_score;
  const totalMax = mcqMax + liveWrittenMax;
  const liveTotal100 =
    liveWrittenScore !== null && totalMax > 0
      ? Math.round(((mcqScore + liveWrittenScore) / totalMax) * 100)
      : session.total_score_100;
  const passMark = session.template_snapshot?.pass_mark ?? 60;
  const livePassed = liveTotal100 !== null ? liveTotal100 >= passMark : session.passed;

  const mcqCorrectCount = mcqs.filter((q) => {
    const chosen = session.mcq_answers?.[q.id];
    return chosen !== undefined && Number(chosen) === Number(q.correct_option_index);
  }).length;

  async function copyLink() {
    if (!session) return;
    const url = `${window.location.origin}/interview-test/${session.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Test link copied");
    } catch {
      toast.error("Could not copy test link");
    }
  }

  async function handleResend() {
    if (!session) return;
    setResending(true);
    const result = await resendInterviewTestInvite(session.id);
    setResending(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Invitation resent");
    onUpdated(result.data);
  }

  async function handleSaveGrades(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;

    const payloadGrades: Record<string, { score: number; feedback?: string }> = {};
    for (const q of written) {
      const entry = grades[q.id];
      const num = Number(entry?.score);
      if (entry?.score === "" || Number.isNaN(num) || num < 0 || num > q.max_points) {
        setError(`Enter a score between 0 and ${q.max_points} for all written questions.`);
        return;
      }
      payloadGrades[q.id] = {
        score: num,
        feedback: entry?.feedback?.trim() || undefined,
      };
    }

    setBusy(true);
    setError("");
    const result = await gradeInterviewTestSession(session.id, {
      grades: payloadGrades,
      grader_notes: graderNotes.trim() || undefined,
    });
    setBusy(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    toast.success("Interview test graded");
    onUpdated(result.data);
  }

  const submittedDate = session.submitted_at
    ? new Date(session.submitted_at).toLocaleDateString()
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        {/* Sticky Header */}
        <SheetHeader className="shrink-0 border-b bg-background px-6 py-4 pr-12 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {interviewTestStatusBadge(session.status)}
              <Badge variant="outline">{session.department}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => void copyLink()}>
                <Copy className="size-3.5" aria-hidden="true" />
                Copy link
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() =>
                  window.open(
                    `${window.location.origin}/interview-test/${session.token}`,
                    "_blank",
                    "noopener,noreferrer",
                  )
                }
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Open
              </Button>
              {canResend && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  disabled={resending}
                  onClick={() => void handleResend()}
                >
                  {resending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Mail className="size-3.5" aria-hidden="true" />
                  )}
                  Resend
                </Button>
              )}
            </div>
          </div>
          <SheetTitle className="mt-2 text-lg font-semibold">
            {session.applicant_name}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {session.applicant_email}
            {session.applicant_phone ? ` · ${session.applicant_phone}` : ""}
            {session.role ? ` · Role: ${session.role.title}` : ""}
            {submittedDate ? ` · Submitted ${submittedDate}` : ""}
          </SheetDescription>
        </SheetHeader>

        {/* Live Score Summary Strip */}
        <div className="grid shrink-0 grid-cols-1 divide-y border-b bg-muted/30 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-3 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Section 1 · MCQ
            </p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">
              {session.mcq_score !== null && session.mcq_max_score !== null
                ? `${session.mcq_score} / ${session.mcq_max_score}`
                : "Pending"}
            </p>
          </div>
          <div className="px-6 py-3 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Section 2 · Written
            </p>
            <p className="mt-0.5 text-base font-semibold tabular-nums">
              {liveWrittenScore !== null
                ? `${liveWrittenScore} / ${liveWrittenMax}`
                : `Pending (${liveWrittenMax} max)`}
            </p>
          </div>
          <div className="px-6 py-3 sm:px-5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Overall ({passMark}% pass)
            </p>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="text-base font-semibold tabular-nums">
                {liveTotal100 !== null ? `${liveTotal100}%` : "Pending"}
              </span>
              {liveTotal100 !== null && livePassed !== null && (
                <Badge
                  variant="outline"
                  className={
                    livePassed
                      ? "border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300 text-[11px]"
                      : "border-destructive/30 bg-destructive/10 text-destructive text-[11px]"
                  }
                >
                  {livePassed ? "Pass" : "Below pass"}
                </Badge>
              )}
            </div>
          </div>
        </div>

        {!canGrade ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                The applicant has not submitted this test yet. Once they submit, Section 1 MCQs will be auto-graded and you can grade Section 2 written answers here.
              </div>
            </div>
            <div className="flex shrink-0 justify-end border-t bg-background px-6 py-3.5">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => void handleSaveGrades(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Section 1: MCQs */}
              {mcqs.length > 0 && (
                <details
                  open={written.length === 0 || mcqs.length <= 3 || session.status === "graded"}
                  className="group rounded-lg border bg-card"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold">
                    <div className="flex items-center gap-2">
                      <span>Section 1: Multiple Choice</span>
                      <Badge variant="secondary" className="tabular-nums text-xs font-normal">
                        {mcqCorrectCount} / {mcqs.length} correct
                      </Badge>
                    </div>
                    <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="space-y-3 border-t p-4">
                    {mcqs.map((q, index) => {
                      const chosen = session.mcq_answers?.[q.id];
                      const isCorrect =
                        chosen !== undefined && Number(chosen) === Number(q.correct_option_index);
                      return (
                        <div key={q.id} className="space-y-1.5 rounded-md border bg-muted/20 p-3.5 text-sm">
                          <div className="flex items-start justify-between gap-3">
                            <p className="font-medium leading-snug">
                              {index + 1}. {q.question}
                            </p>
                            {isCorrect ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />+{q.points}
                              </span>
                            ) : (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive tabular-nums">
                                <XCircle className="size-3.5" aria-hidden="true" />0 / {q.points}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Applicant answer:{" "}
                            <span className="font-medium text-foreground">
                              {chosen !== undefined && q.options[Number(chosen)] !== undefined
                                ? q.options[Number(chosen)]
                                : "No answer"}
                            </span>
                          </p>
                          {!isCorrect && (
                            <p className="text-xs text-emerald-700 dark:text-emerald-400">
                              Correct answer: {q.options[q.correct_option_index]}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}

              {/* Section 2: Written Questions */}
              {written.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold">
                    Section 2: Written Questions (HR Grading)
                  </h3>
                  {written.map((q, index) => {
                    const answer = session.written_answers?.[q.id] ?? "";
                    const current = grades[q.id] ?? { score: "", feedback: "" };
                    const halfPts = Math.round((q.max_points / 2) * 2) / 2;
                    return (
                      <div key={q.id} className="space-y-3.5 rounded-lg border bg-card p-4">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium leading-snug">
                            {index + 1}. {q.question}
                          </p>
                          <Badge variant="outline" className="shrink-0 tabular-nums text-xs">
                            Max {q.max_points} pts
                          </Badge>
                        </div>

                        {q.guide && (
                          <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                            <strong className="text-foreground">Grading guide:</strong> {q.guide}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Applicant&apos;s response
                          </p>
                          <div className="rounded-md border bg-background p-3.5 text-sm leading-relaxed whitespace-pre-wrap">
                            {answer || (
                              <span className="italic text-muted-foreground">
                                No response submitted.
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <Label htmlFor={`grade-score-${q.id}`} className="text-xs">
                                Score (0–{q.max_points})
                              </Label>
                              <div className="flex items-center gap-1">
                                {[
                                  { label: "0", val: "0" },
                                  { label: "½", val: String(halfPts) },
                                  { label: "Full", val: String(q.max_points) },
                                ].map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      setGrades((prev) => ({
                                        ...prev,
                                        [q.id]: {
                                          ...(prev[q.id] ?? { score: "", feedback: "" }),
                                          score: preset.val,
                                        },
                                      }))
                                    }
                                    className="rounded border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <Input
                              id={`grade-score-${q.id}`}
                              type="number"
                              step="0.5"
                              min={0}
                              max={q.max_points}
                              required
                              value={current.score}
                              onChange={(e) =>
                                setGrades((prev) => ({
                                  ...prev,
                                  [q.id]: {
                                    ...(prev[q.id] ?? { score: "", feedback: "" }),
                                    score: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor={`grade-feedback-${q.id}`} className="text-xs">
                              Feedback (optional)
                            </Label>
                            <Input
                              id={`grade-feedback-${q.id}`}
                              value={current.feedback}
                              onChange={(e) =>
                                setGrades((prev) => ({
                                  ...prev,
                                  [q.id]: {
                                    ...(prev[q.id] ?? { score: "", feedback: "" }),
                                    feedback: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Notes on this answer..."
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="grader-notes">Overall grader notes (optional)</Label>
                <Textarea
                  id="grader-notes"
                  rows={3}
                  value={graderNotes}
                  onChange={(e) => setGraderNotes(e.target.value)}
                  placeholder="Summary notes for HR or management review..."
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 space-y-2 border-t bg-background px-6 py-3.5">
              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onOpenChange(false)}
                >
                  Close
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {busy
                    ? "Saving…"
                    : session.status === "graded"
                      ? "Update grades"
                      : "Save grades"}
                </Button>
              </div>
            </div>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
