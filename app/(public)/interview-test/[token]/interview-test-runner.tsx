"use client";

import { memo, useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Clock, FileCheck2, Loader2, ShieldAlert } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { ComprehensionPassageContent } from "@/components/interview-tests/comprehension-passage";
import {
  savePublicAnswers,
  startPublicQuestions,
  startPublicReading,
  submitPublicInterviewTest,
} from "@/lib/api/interview-test";
import type { PublicInterviewTestState } from "@/lib/types/interview-test";
import { cn } from "@/lib/utils";

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatMinutesLabel(seconds: number): string {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `${mins} minute${mins === 1 ? "" : "s"}`;
}

const CountdownBadge = memo(function CountdownBadge({
  initialSeconds,
  onExpire,
  defaultTone = "primary",
}: {
  initialSeconds: number;
  onExpire: () => void;
  defaultTone?: "primary" | "amber";
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(Math.max(0, Math.floor(initialSeconds)));
  const [announcement, setAnnouncement] = useState("");
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    setSecondsLeft(Math.max(0, Math.floor(initialSeconds)));
    expiredRef.current = false;
  }, [initialSeconds]);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!expiredRef.current) {
            expiredRef.current = true;
            onExpireRef.current();
          }
          return 0;
        }
        const next = prev - 1;
        if (next === 300) setAnnouncement("5 minutes remaining");
        else if (next === 120) setAnnouncement("2 minutes remaining");
        else if (next === 60) setAnnouncement("1 minute remaining");
        else if (next === 30) setAnnouncement("30 seconds remaining");
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isCritical = secondsLeft < 30;
  const isLow = !isCritical && secondsLeft < 120;

  return (
    <>
      <div
        className={cn(
          "flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-sm font-semibold tabular-nums transition-colors",
          isCritical
            ? "border-destructive/40 bg-destructive/10 text-destructive"
            : isLow
              ? "border-amber-300 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:text-amber-300"
              : "bg-muted/60 text-foreground"
        )}
      >
        <Clock
          className={cn(
            "size-4",
            isCritical
              ? "text-destructive"
              : isLow || defaultTone === "amber"
                ? "text-amber-600 dark:text-amber-400"
                : "text-primary"
          )}
        />
        <span>{formatCountdown(secondsLeft)}</span>
      </div>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </>
  );
});

export function InterviewTestRunner({
  token,
  initialState,
}: {
  token: string;
  initialState: PublicInterviewTestState;
}) {
  const [state, setState] = useState<PublicInterviewTestState>(initialState);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>(
    initialState.mcq_answers ?? {}
  );
  const [writtenAnswers, setWrittenAnswers] = useState<Record<string, string>>(
    initialState.written_answers ?? {}
  );
  const [busy, setBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");

  const latestAnswers = useRef({ mcqAnswers, writtenAnswers });
  latestAnswers.current = { mcqAnswers, writtenAnswers };
  const hasEditedRef = useRef(false);

  function applyState(next: PublicInterviewTestState) {
    setState(next);
    if (next.status !== "in_progress") {
      hasEditedRef.current = false;
      setSaveStatus("idle");
    } else {
      setMcqAnswers((prev) => ({ ...(next.mcq_answers ?? {}), ...prev }));
      setWrittenAnswers((prev) => ({ ...(next.written_answers ?? {}), ...prev }));
    }
  }

  // Warn before closing or refreshing while a timed phase is active
  useEffect(() => {
    if (state.status !== "reading" && state.status !== "in_progress") return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [state.status]);

  // Debounced autosave while in_progress (skips initial mount until first edit)
  useEffect(() => {
    if (state.status !== "in_progress" || !hasEditedRef.current) return;
    const timer = setTimeout(async () => {
      setSaveStatus("saving");
      const res = await savePublicAnswers(token, {
        mcq_answers: latestAnswers.current.mcqAnswers,
        written_answers: latestAnswers.current.writtenAnswers,
      });
      setSaveStatus(res.success ? "saved" : "error");
    }, 1500);
    return () => clearTimeout(timer);
  }, [mcqAnswers, writtenAnswers, state.status, token]);

  async function handleStartReading() {
    setBusy(true);
    setError("");
    const result = await startPublicReading(token);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    applyState(result.data);
  }

  async function handleProceedToQuestions() {
    setBusy(true);
    setError("");
    const result = await startPublicQuestions(token);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    applyState(result.data);
  }

  async function handleSubmit() {
    setConfirmOpen(false);
    setBusy(true);
    setError("");
    const result = await submitPublicInterviewTest(token, {
      mcq_answers: latestAnswers.current.mcqAnswers,
      written_answers: latestAnswers.current.writtenAnswers,
    });
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    applyState(result.data);
  }

  if (state.status === "expired") {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="size-5" />
            <CardTitle>
              <h1 className="text-xl font-semibold">Interview Test Link Expired</h1>
            </CardTitle>
          </div>
          <CardDescription>
            This test link for {state.department} has expired. Please contact ASPOM HR if you need a new invitation.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (state.status === "submitted" || state.status === "graded") {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-7" />
          </div>
          <CardTitle>
            <h1 className="text-xl font-semibold">Test Submitted</h1>
          </CardTitle>
          <CardDescription>
            Thank you, {state.applicant_name}. Your responses for the{" "}
            <span className="font-medium text-foreground">{state.department}</span>{" "}
            interview test have been recorded.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center text-sm text-muted-foreground">
          {state.status === "graded"
            ? "Your assessment has been completed and scored. HR will reach out with next steps."
            : "Your multiple-choice section has been scored, and HR will review your written responses shortly."}
        </CardContent>
      </Card>
    );
  }

  if (state.status === "invited") {
    return (
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary">{state.department}</Badge>
            <span className="text-xs text-muted-foreground">Applicant: {state.applicant_name}</span>
          </div>
          <CardTitle>
            <h1 className="mt-2 text-2xl font-bold">{state.title}</h1>
          </CardTitle>
          <CardDescription>
            {state.instructions ||
              "Read the comprehension material carefully within the allotted time, then proceed to answer the questions."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <BookOpen className="size-4 text-primary" />
                Step 1: Reading Phase
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatMinutesLabel(state.reading_duration_seconds)} to read the comprehension material. The passage will close once you move to the questions.
              </p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <FileCheck2 className="size-4 text-primary" />
                Step 2: Questions Phase
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatMinutesLabel(state.test_duration_seconds)} total for Section 1 ({state.mcq_count} MCQ{state.mcq_count === 1 ? "" : "s"}) and Section 2 ({state.written_count} written question{state.written_count === 1 ? "" : "s"}).
              </p>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="lg" disabled={busy} onClick={() => void handleStartReading()}>
            {busy ? <Loader2 className="animate-spin" /> : <BookOpen />}
            Start reading
          </Button>
        </CardFooter>
      </Card>
    );
  }

  if (state.status === "reading") {
    return (
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="secondary">{state.department}</Badge>
              <CardTitle>
                <h1 className="mt-2 text-xl font-bold">
                  {state.comprehension_title || "Reading Material"}
                </h1>
              </CardTitle>
              <CardDescription>
                Study this passage carefully. It will be hidden once you proceed to the questions or when the timer ends.
              </CardDescription>
            </div>
            <CountdownBadge
              initialSeconds={state.reading_remaining_seconds ?? 0}
              onExpire={() => void handleProceedToQuestions()}
              defaultTone="amber"
            />
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <ComprehensionPassageContent content={state.comprehension_passage ?? ""} />
          {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        </CardContent>
        <CardFooter className="justify-end border-t pt-4">
          <Button disabled={busy} onClick={() => void handleProceedToQuestions()}>
            {busy && <Loader2 className="animate-spin" />}
            Proceed to questions
          </Button>
        </CardFooter>
      </Card>
    );
  }

  // in_progress
  const totalQuestions = state.mcq_questions.length + state.written_questions.length;
  const answeredMcqCount = state.mcq_questions.filter(
    (q) => mcqAnswers[q.id] !== undefined
  ).length;
  const answeredWrittenCount = state.written_questions.filter(
    (q) => (writtenAnswers[q.id] ?? "").trim().length > 0
  ).length;
  const answeredCount = answeredMcqCount + answeredWrittenCount;
  const unansweredCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div className="space-y-6">
      <Card className="sticky top-4 z-10 border-primary/20 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <h1 className="text-sm font-semibold">{state.title}</h1>
            <p className="text-xs text-muted-foreground">
              {state.department} · {state.applicant_name} ·{" "}
              <span className="tabular-nums font-medium text-foreground">
                {answeredCount} / {totalQuestions} answered
              </span>
            </p>
            <p
              role="status"
              aria-live="polite"
              className={cn(
                "text-[11px]",
                saveStatus === "error"
                  ? "text-destructive"
                  : "text-muted-foreground"
              )}
            >
              {saveStatus === "saving" && "Saving draft…"}
              {saveStatus === "saved" && "Draft saved"}
              {saveStatus === "error" && "Draft save failed — answers will still submit"}
            </p>
          </div>
          <CountdownBadge
            initialSeconds={state.test_remaining_seconds ?? 0}
            onExpire={() => void handleSubmit()}
          />
        </CardContent>
      </Card>

      {state.mcq_questions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Section 1: Multiple Choice Questions</CardTitle>
            <CardDescription>Select the best answer for each question.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {state.mcq_questions.map((q, index) => {
              const selected = mcqAnswers[q.id];
              return (
                <div key={q.id} className="space-y-3 border-b pb-5 last:border-b-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium leading-relaxed">
                      {index + 1}. {q.question}
                    </p>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {q.points} pt{q.points === 1 ? "" : "s"}
                    </span>
                  </div>
                  <RadioGroup
                    value={selected !== undefined ? String(selected) : ""}
                    onValueChange={(value) => {
                      hasEditedRef.current = true;
                      setMcqAnswers((prev) => ({ ...prev, [q.id]: Number(value) }));
                    }}
                    className="space-y-2"
                  >
                    {q.options.map((option, optIdx) => {
                      const inputId = `${q.id}-opt-${optIdx}`;
                      const isSelected = selected === optIdx;
                      return (
                        <Label
                          key={inputId}
                          htmlFor={inputId}
                          className={cn(
                            "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal transition-colors hover:bg-muted/50",
                            isSelected && "border-primary bg-primary/5"
                          )}
                        >
                          <RadioGroupItem value={String(optIdx)} id={inputId} />
                          <span className="leading-snug">{option}</span>
                        </Label>
                      );
                    })}
                  </RadioGroup>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {state.written_questions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Section 2: Written Questions</CardTitle>
            <CardDescription>Provide clear, well-structured responses.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {state.written_questions.map((q, index) => (
              <div key={q.id} className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <Label htmlFor={`written-${q.id}`} className="text-sm font-medium leading-relaxed">
                    {index + 1}. {q.question}
                  </Label>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    Max {q.max_points} pts
                  </span>
                </div>
                <Textarea
                  id={`written-${q.id}`}
                  rows={5}
                  value={writtenAnswers[q.id] ?? ""}
                  onChange={(event) => {
                    hasEditedRef.current = true;
                    setWrittenAnswers((prev) => ({ ...prev, [q.id]: event.target.value }));
                  }}
                  placeholder="Write your response here..."
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end">
        <Button size="lg" disabled={busy} onClick={() => setConfirmOpen(true)}>
          {busy && <Loader2 className="animate-spin" />}
          Submit test
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit your interview test?</AlertDialogTitle>
            <AlertDialogDescription>
              You have answered{" "}
              <span className="font-medium text-foreground">
                {answeredCount} of {totalQuestions}
              </span>{" "}
              questions.
              {unansweredCount > 0
                ? ` You still have ${unansweredCount} unanswered question${unansweredCount === 1 ? "" : "s"}.`
                : " All questions have been answered."}{" "}
              You will not be able to edit your answers after submitting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Review answers</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void handleSubmit()}>
              {busy && <Loader2 className="animate-spin" />}
              Submit test
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
