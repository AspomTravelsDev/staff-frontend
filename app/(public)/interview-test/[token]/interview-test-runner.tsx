"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Clock, FileCheck2, Loader2, ShieldAlert } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
import {
  savePublicAnswers,
  startPublicQuestions,
  startPublicReading,
  submitPublicInterviewTest,
} from "@/lib/api/interview-test";
import type { PublicInterviewTestState } from "@/lib/types/interview-test";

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
  const [readingSecondsLeft, setReadingSecondsLeft] = useState<number>(
    initialState.reading_remaining_seconds ?? 0
  );
  const [testSecondsLeft, setTestSecondsLeft] = useState<number>(
    initialState.test_remaining_seconds ?? 0
  );
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const latestAnswers = useRef({ mcqAnswers, writtenAnswers });
  latestAnswers.current = { mcqAnswers, writtenAnswers };
  const autoTriggered = useRef({ reading: false, submit: false });

  function applyState(next: PublicInterviewTestState) {
    setState(next);
    if (next.reading_remaining_seconds !== null) {
      setReadingSecondsLeft(next.reading_remaining_seconds);
    }
    if (next.test_remaining_seconds !== null) {
      setTestSecondsLeft(next.test_remaining_seconds);
    }
    if (next.status === "in_progress") {
      setMcqAnswers((prev) => ({ ...(next.mcq_answers ?? {}), ...prev }));
      setWrittenAnswers((prev) => ({ ...(next.written_answers ?? {}), ...prev }));
    }
  }

  // Reading countdown timer
  useEffect(() => {
    if (state.status !== "reading") return;
    autoTriggered.current.reading = false;
    const interval = setInterval(() => {
      setReadingSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!autoTriggered.current.reading) {
            autoTriggered.current.reading = true;
            void handleProceedToQuestions();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  // Test countdown timer
  useEffect(() => {
    if (state.status !== "in_progress") return;
    autoTriggered.current.submit = false;
    const interval = setInterval(() => {
      setTestSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!autoTriggered.current.submit) {
            autoTriggered.current.submit = true;
            void handleSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  // Debounced autosave while in_progress
  useEffect(() => {
    if (state.status !== "in_progress") return;
    const timer = setTimeout(async () => {
      setSaving(true);
      await savePublicAnswers(token, {
        mcq_answers: latestAnswers.current.mcqAnswers,
        written_answers: latestAnswers.current.writtenAnswers,
      });
      setSaving(false);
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

  async function handleSubmit(isAuto = false) {
    if (!isAuto && !window.confirm("Submit your test now? You will not be able to edit your answers after submitting.")) {
      return;
    }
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
            <CardTitle>Interview Test Link Expired</CardTitle>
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
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="size-7" />
          </div>
          <CardTitle>Test Submitted</CardTitle>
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
          <CardTitle className="mt-2 text-2xl">{state.title}</CardTitle>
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
              <CardTitle className="mt-2">
                {state.comprehension_title || "Reading Material"}
              </CardTitle>
              <CardDescription>
                Study this passage carefully. It will be hidden once you proceed to the questions or when the timer ends.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm font-semibold tabular-nums">
              <Clock className="size-4 text-amber-600" />
              <span>{formatCountdown(readingSecondsLeft)}</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed text-foreground">
            {state.comprehension_passage}
          </div>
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
  return (
    <div className="space-y-6">
      <Card className="sticky top-4 z-10 border-primary/20 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <p className="text-sm font-semibold">{state.title}</p>
            <p className="text-xs text-muted-foreground">
              {state.department} · {state.applicant_name}
              {saving ? " · Saving draft…" : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-md border bg-muted/60 px-3 py-1.5 font-mono text-sm font-semibold tabular-nums">
            <Clock className="size-4 text-primary" />
            <span>{formatCountdown(testSecondsLeft)}</span>
          </div>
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
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {q.points} pt{q.points === 1 ? "" : "s"}
                    </span>
                  </div>
                  <RadioGroup
                    value={selected !== undefined ? String(selected) : ""}
                    onValueChange={(value) =>
                      setMcqAnswers((prev) => ({ ...prev, [q.id]: Number(value) }))
                    }
                    className="space-y-2"
                  >
                    {q.options.map((option, optIdx) => {
                      const inputId = `${q.id}-opt-${optIdx}`;
                      return (
                        <div key={inputId} className="flex items-center space-x-2.5">
                          <RadioGroupItem value={String(optIdx)} id={inputId} />
                          <Label htmlFor={inputId} className="cursor-pointer font-normal">
                            {option}
                          </Label>
                        </div>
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
                  <span className="shrink-0 text-xs text-muted-foreground">
                    Max {q.max_points} pts
                  </span>
                </div>
                <Textarea
                  id={`written-${q.id}`}
                  rows={5}
                  value={writtenAnswers[q.id] ?? ""}
                  onChange={(event) =>
                    setWrittenAnswers((prev) => ({ ...prev, [q.id]: event.target.value }))
                  }
                  placeholder="Write your response here..."
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end">
        <Button size="lg" disabled={busy} onClick={() => void handleSubmit(false)}>
          {busy && <Loader2 className="animate-spin" />}
          Submit test
        </Button>
      </div>
    </div>
  );
}
