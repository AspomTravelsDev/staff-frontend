"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, Loader2, Mail, XCircle } from "lucide-react";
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
      return <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-300">Reading</Badge>;
    case "in_progress":
      return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300">In progress</Badge>;
    case "submitted":
      return <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-300">Awaiting grading</Badge>;
    case "graded":
      return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300">Graded</Badge>;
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

  function copyLink() {
    if (!session) return;
    const url = `${window.location.origin}/interview-test/${session.token}`;
    void navigator.clipboard.writeText(url);
    toast.success("Test link copied");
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            {interviewTestStatusBadge(session.status)}
            <Badge variant="outline">{session.department}</Badge>
          </div>
          <SheetTitle className="mt-1">{session.applicant_name}</SheetTitle>
          <SheetDescription>
            {session.applicant_email}
            {session.applicant_phone ? ` · ${session.applicant_phone}` : ""}
            {session.role ? ` · Role: ${session.role.title}` : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={copyLink}>
              <Copy className="size-3.5" />
              Copy test link
            </Button>
            {canResend && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resending}
                onClick={() => void handleResend()}
              >
                {resending ? <Loader2 className="size-3.5 animate-spin" /> : <Mail className="size-3.5" />}
                Resend email
              </Button>
            )}
          </div>

          {/* Score summary */}
          <div className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Section 1 (MCQs)</p>
              <p className="font-semibold tabular-nums">
                {session.mcq_score !== null && session.mcq_max_score !== null
                  ? `${session.mcq_score} / ${session.mcq_max_score}`
                  : "Pending"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Section 2 (Written)</p>
              <p className="font-semibold tabular-nums">
                {session.written_score !== null && session.written_max_score !== null
                  ? `${session.written_score} / ${session.written_max_score}`
                  : "Pending"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Overall</p>
              <p className="font-semibold tabular-nums">
                {session.total_score_100 !== null
                  ? `${session.total_score_100}% (${session.passed ? "Pass" : "Below pass mark"})`
                  : "Pending"}
              </p>
            </div>
          </div>

          {!canGrade ? (
            <p className="text-sm text-muted-foreground">
              The applicant has not submitted this test yet. Once they submit, Section 1 MCQs will be auto-graded and you can grade Section 2 written answers here.
            </p>
          ) : (
            <form onSubmit={(e) => void handleSaveGrades(e)} className="space-y-6">
              {mcqs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Section 1: Multiple Choice (Auto-graded)</h3>
                  <div className="space-y-3">
                    {mcqs.map((q, index) => {
                      const chosen = session.mcq_answers?.[q.id];
                      const isCorrect = chosen !== undefined && Number(chosen) === Number(q.correct_option_index);
                      return (
                        <div key={q.id} className="rounded-md border p-3 text-sm space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium">
                              {index + 1}. {q.question}
                            </p>
                            {isCorrect ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 shrink-0">
                                <CheckCircle2 className="size-3.5" />+{q.points}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive shrink-0">
                                <XCircle className="size-3.5" />0 / {q.points}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Applicant answer:{" "}
                            <span className="text-foreground">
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
                </div>
              )}

              {written.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold">Section 2: Written Questions (HR Grading)</h3>
                  {written.map((q, index) => {
                    const answer = session.written_answers?.[q.id] ?? "";
                    const current = grades[q.id] ?? { score: "", feedback: "" };
                    return (
                      <div key={q.id} className="space-y-3 rounded-md border p-4">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium">
                            {index + 1}. {q.question}
                          </p>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            Max {q.max_points} pts
                          </span>
                        </div>
                        {q.guide && (
                          <p className="rounded bg-muted/50 p-2 text-xs text-muted-foreground">
                            <strong>Grading guide:</strong> {q.guide}
                          </p>
                        )}
                        <div className="rounded bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                          {answer || <span className="italic text-muted-foreground">No response submitted.</span>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <Label htmlFor={`grade-score-${q.id}`}>Score (0–{q.max_points})</Label>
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
                                  [q.id]: { ...current, score: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor={`grade-feedback-${q.id}`}>Feedback (optional)</Label>
                            <Input
                              id={`grade-feedback-${q.id}`}
                              value={current.feedback}
                              onChange={(e) =>
                                setGrades((prev) => ({
                                  ...prev,
                                  [q.id]: { ...current, feedback: e.target.value },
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

              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

              <div className="flex justify-end gap-2 border-t pt-4">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />}
                  {session.status === "graded" ? "Update grades" : "Save grades"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
