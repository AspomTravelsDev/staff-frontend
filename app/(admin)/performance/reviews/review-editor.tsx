"use client";

import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClipboardList, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { callAction } from "@/lib/api/action-result";
import { getAssignedReview, saveReviewDraft, submitReview } from "@/lib/api/performance-review.actions";
import { queryKeys } from "@/lib/api/query-keys";
import { appraisalRatingScale, assessmentValues, formatAppraisalTime } from "@/lib/performance-self-assessment";
import { formatPerformanceDate, formatPerformanceMonth, reviewStageLabel, reviewStatusLabel } from "@/lib/performance-review";
import type { AppraisalAssessment } from "@/lib/types/performance-appraisal";
import type { ReviewDetail } from "@/lib/types/performance-review";
import { PerformancePageHeader } from "@/components/performance/performance-page-header";
import { AppraisalPdfButton } from "@/components/performance/appraisal-pdf-button";
import { PerformanceTour, PerformanceTourButton } from "@/components/performance/performance-tour";
import { FormattedChatMessage } from "@/components/chat/formatted-chat-message";

const sectionCommentLabels: Record<string, string> = {
  job_achievements: "Job achievements", initiatives_achieved: "Initiatives achieved",
  improvement_areas: "Improvement areas", recommendation: "Suggestion / recommendation",
  justification: "Justification", management_comment: "Management comment",
};

export function ReviewEditor({ initialReview }: { initialReview: ReviewDetail }) {
  const router = useRouter();
  const client = useQueryClient();
  const [review, setReview] = useState(initialReview);
  const [values, setValues] = useState(() => assessmentValues(initialReview.criteria, initialReview.assessment, initialReview.version));
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"submit" | "discard" | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(assessmentValues(review.criteria, review.assessment, review.version));
  const isMp = review.stage === "mp";
  const isStructured = review.type === "appraisal";
  const nextReviewer = isStructured ? "Management" : review.stage === "supervisor" || (review.stage === "reviewer" && review.hr_reviewer_name)
    ? "HR"
    : review.stage === "hr" ? review.compliance_reviewer_name ? "Compliance" : "MP" : "MP";
  const previousRatings = review.preceding_assessments.filter((assessment) => assessment.answers.some((answer) => answer.rating !== null));
  const staffAssessment = review.preceding_assessments.find((assessment) => assessment.stage === "self");
  const otherPreviousRatings = previousRatings.filter((assessment) => assessment.stage !== "self");
  const staffRatings = staffAssessment?.answers.flatMap((answer) => answer.rating === null ? [] : [answer.rating]) ?? [];
  const staffAverage = staffRatings.length ? staffRatings.reduce((sum, rating) => sum + rating, 0) / staffRatings.length : null;
  const ownRatings = values.answers.flatMap((answer) => answer.rating === null ? [] : [answer.rating]);
  const ownTotal = ownRatings.reduce((sum, rating) => sum + rating, 0);
  const ownAverage = ownRatings.length ? ownTotal / ownRatings.length : null;
  const intermediateAssessment = review.preceding_assessments.find(
    (assessment) =>
      assessment.stage === "supervisor" ||
      assessment.stage === "compliance" ||
      assessment.stage === "reviewer",
  );
  const mpAssessment = review.preceding_assessments.find(
    (assessment) => assessment.stage === "mp",
  );
  const intermediateAverageLabel =
    review.reviewer_route === "compliance"
      ? "Compliance average"
      : "Supervisor average";
  const appraisalScaleLabels = ["Unsatisfactory · <50%", "Requires improvement · 50–69%", "Satisfactory · 70–80%", "Exceeded expectations · 81–90%", "Exceptional · >90%"];

  function assessmentAverage(assessment: AppraisalAssessment | undefined) {
    const ratings =
      assessment?.answers.flatMap((answer) =>
        answer.rating === null ? [] : [answer.rating],
      ) ?? [];
    return ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : null;
  }

  const intermediateAverage =
    !isMp && (review.can_review || Boolean(review.assessment))
      ? ownAverage
      : assessmentAverage(intermediateAssessment);
  const managementAverage =
    isMp && (review.can_review || Boolean(review.assessment))
      ? ownAverage
      : assessmentAverage(mpAssessment);

  function updateRating(index: number, value: string) {
    const numericValue = value === "" ? null : Number(value);
    setValues((previous) => ({
      ...previous,
      answers: previous.answers.map((answer, answerIndex) =>
        answerIndex === index
          ? {
              ...answer,
              rating:
                numericValue !== null && numericValue >= 1 && numericValue <= 5
                  ? (numericValue as 1 | 2 | 3 | 4 | 5)
                  : null,
            }
          : answer,
      ),
    }));
    setError("");
  }

  function focusNextRating(
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement>("[data-review-rating]"),
    );
    const nextInput = inputs[index + 1];
    nextInput?.focus();
  }

  function previousStageLabel(stage: string): string {
    if (stage === "self") return "Staff";
    if (stage === "supervisor") return "Supervisor";
    if (stage === "hr") return "HR";
    if (stage === "compliance") return "Compliance";
    if (stage === "reviewer") return review.reviewer_route === "compliance" ? "Compliance" : "Supervisor";
    return review.type === "appraisal" ? "Management" : "MP";
  }

  function acceptSaved(saved: ReviewDetail) {
    setReview(saved);
    setValues(assessmentValues(saved.criteria, saved.assessment, saved.version));
    setError("");
  }

  const save = useMutation({
    mutationFn: (submit: boolean) => callAction(() => submit ? submitReview(review.id, values) : saveReviewDraft(review.id, values)),
    onSuccess: (saved, submitted) => {
      acceptSaved(saved);
      void client.invalidateQueries({ queryKey: ["performance", "available-reviews"] });
      void client.invalidateQueries({ queryKey: ["notifications"] });
      void client.invalidateQueries({ queryKey: queryKeys.performance.appraisals.all() });
      void client.invalidateQueries({ queryKey: queryKeys.performance.stats() });
      const next = saved.current_stage === "supervisor" || saved.current_stage === "reviewer" ? "Supervisor"
        : saved.current_stage === "hr" ? "HR"
        : saved.current_stage === "compliance" ? "Compliance"
        : saved.current_stage === "mp" ? saved.type === "appraisal" ? "Management" : "MP" : "MP";
      toast.success(submitted ? saved.status === "completed" ? "Appraisal completed" : `Review submitted to ${next}` : "Review draft saved");
    },
    onError: (failure) => setError(failure instanceof Error ? failure.message : "Unable to save your review. Please try again."),
  });
  const reload = useMutation({ mutationFn: () => callAction(() => getAssignedReview(review.id)), onSuccess: acceptSaved, onError: (failure) => setError(failure instanceof Error ? failure.message : "Unable to reload saved review.") });
  const pending = save.isPending || reload.isPending;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (isStructured && values.answers.some((answer) => answer.rating === null)) {
      setError("Rate every criterion before submitting.");
      document.getElementById("appraisal-ratings")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const requiredComments = isStructured ? review.stage === "mp" ? ["management_comment"] : ["improvement_areas", "recommendation", "justification"] : [];
    if (isStructured && requiredComments.some((key) => !values.section_comments?.[key as keyof NonNullable<typeof values.section_comments>]?.trim())) {
      setError("Complete all required comment fields before submitting.");
      return;
    }
    if (!isStructured && !values.comment?.trim()) {
      setError(isMp ? "Add a final comment before completing this appraisal." : "Add an overall comment before submitting this review.");
      document.getElementById("review-overall-comment")?.focus();
      return;
    }
    setDialog("submit");
  }

  return <div className="space-y-6 pb-8">
    <PerformanceTour tourId="review-editor" />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={pending} onClick={() => dirty ? setDialog("discard") : router.push(review.period_id ? `/performance/reviews/periods/${review.period_id}` : `/performance/reviews?type=${review.type}`)}>{review.period_id ? "Back to period reviews" : "Back to Performance Review"}</Button>
      <div className="flex flex-wrap items-center gap-2">
        {review.status === "completed" && (
          <AppraisalPdfButton data={review} label="Download Branded PDF" />
        )}
        <PerformanceTourButton tourId="review-editor" />
      </div>
    </div>
    <div id="tour-re-header">
      <PerformancePageHeader eyebrow={`${review.type === "appraisal" ? "Appraisal" : "Monthly KPI appraisal"} · ${formatPerformanceMonth(review.month)}`} title={reviewStageLabel(review)} description={`${review.employee_name} · ${review.employee_staff_id} · ${review.department} · Deadline ${formatPerformanceDate(review.submission_deadline)}`} icon={ClipboardList} actions={<div className="flex flex-wrap items-center gap-2">{review.status === "completed" && <AppraisalPdfButton data={review} label="Download PDF" />}<Badge variant="outline">{reviewStatusLabel(review)}</Badge></div>} />
    </div>
    {error && <div role="alert" className="space-y-2 text-sm text-destructive"><p>{error}</p><p>If this review changed elsewhere, reload its saved version. Reloading discards unsaved edits on this page.</p><Button variant="outline" disabled={pending} onClick={() => reload.mutate()}>Reload saved review</Button></div>}
    {review.final_score !== null && <p className="text-lg font-semibold tabular-nums">{review.type === "appraisal" ? `Final total ${review.total_score ?? "—"} / ${review.total_max_score ?? "—"} · ` : "Final score: "}{Number(review.final_score).toFixed(2)} / 5</p>}
    <section aria-labelledby="previous-assessments-heading" className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="previous-assessments-heading" className="text-lg font-semibold">Ratings submitted so far</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          {!review.can_review
            ? "All submitted ratings and review comments are read-only."
            : isStructured
              ? "Earlier scores are read-only. Enter your ratings in the table and complete your review comments below."
              : "Earlier scores are read-only. Add your review comment below."}
        </p>
      </div>
      {isStructured && <div id="tour-re-averages" className="grid gap-3 sm:grid-cols-3" aria-label="Assessment averages">
        {[
          ["Staff average", staffAverage],
          [intermediateAverageLabel, intermediateAverage],
          ["Management average", managementAverage],
        ].map(([label, average]) => (
          <div key={label as string} className="rounded-lg border bg-muted/30 px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">{label as string}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {typeof average === "number" ? `${average.toFixed(2)} / 5` : "—"}
            </p>
          </div>
        ))}
      </div>}
      {previousRatings.length || isStructured ? (
        <div className="space-y-3">
          {isStructured && (
            <div className="sticky top-2 z-10 rounded-lg border border-primary/20 bg-card/95 p-3 shadow-sm backdrop-blur">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide">Rating scale</p>
                {appraisalScaleLabels.map((label, index) => (
                  <div key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{index + 1}</span>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              {review.can_review && (
                <p className="mt-2 text-xs text-muted-foreground">Press Enter in a rating field to move to the next criterion.</p>
              )}
            </div>
          )}
          <div id="tour-re-table" className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-56">{isStructured ? "Key result area / indicator" : "KPI"}</TableHead>
                  {staffAssessment && <TableHead className="min-w-36">Staff</TableHead>}
                  {isStructured && (review.can_review || Boolean(review.assessment)) && (
                    <TableHead className="w-36 min-w-36">{isMp ? "Management rating" : "Your rating"}</TableHead>
                  )}
                  {otherPreviousRatings.map((assessment) => <TableHead key={assessment.id} className="min-w-36">{previousStageLabel(assessment.stage)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {review.criteria.map((criterion, index) => {
                  const staffAnswer = staffAssessment?.answers.find((answer) => answer.criterion_id === criterion.id);
                  const staffIsNa = Boolean(staffAnswer?.is_not_applicable);
                  const staffRating = staffIsNa ? null : staffAnswer?.rating;
                  const staffScale = appraisalRatingScale.find((item) => item.value === staffRating);
                  const ownRating = values.answers[index]?.rating ?? null;
                  const ownScale = appraisalRatingScale.find((item) => item.value === ownRating);
                  return (
                    <TableRow key={criterion.id}>
                      <TableCell className="max-w-80 font-medium">
                        {criterion.key_result_area && <span className="mb-1 block text-xs font-normal text-muted-foreground">{criterion.key_result_area}</span>}
                        {criterion.name}
                        {review.type !== "appraisal" && staffAnswer?.comment && (
                          <span className="mt-1 block whitespace-pre-wrap text-xs font-normal text-muted-foreground">
                            {staffIsNa ? "N/A justification: " : "Staff comment: "}
                            {staffAnswer.comment}
                          </span>
                        )}
                      </TableCell>
                      {staffAssessment && (
                        <TableCell>
                          {staffIsNa ? (
                            <>
                              <span className="inline-block rounded bg-muted px-2 py-0.5 text-xs font-semibold">N/A</span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">Not applicable</span>
                            </>
                          ) : staffScale ? (
                            <>
                              <span className="font-semibold tabular-nums">{staffScale.value} / 5</span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">{appraisalScaleLabels[staffScale.value - 1]}</span>
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      )}
                      {isStructured && (review.can_review || Boolean(review.assessment)) && (
                        <TableCell>
                          {review.can_review ? (
                            <Input
                              data-review-rating
                              disabled={pending}
                              className="h-11 w-20 border-2 border-primary/40 bg-primary/5 px-3 text-center text-lg font-semibold tabular-nums shadow-sm focus-visible:border-primary focus-visible:bg-background"
                              type="number"
                              min={1}
                              max={5}
                              step={1}
                              inputMode="numeric"
                              aria-label={`${isMp ? "Management" : "Your"} rating for ${criterion.name}`}
                              value={ownRating?.toString() ?? ""}
                              onKeyDown={(event) => focusNextRating(event, index)}
                              onChange={(event) => updateRating(index, event.target.value)}
                            />
                          ) : ownScale ? (
                            <>
                              <span className="font-semibold tabular-nums">{ownScale.value} / 5</span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">
                                {appraisalScaleLabels[ownScale.value - 1]}
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      )}
                      {otherPreviousRatings.map((assessment) => {
                        const rating = assessment.answers.find((answer) => answer.criterion_id === criterion.id)?.rating;
                        const scale = appraisalRatingScale.find((item) => item.value === rating);
                        return <TableCell key={assessment.id}>{scale ? <><span className="font-semibold tabular-nums">{scale.value} / 5</span><span className="mt-0.5 block text-xs text-muted-foreground">{appraisalScaleLabels[scale.value - 1]}</span></> : "—"}</TableCell>;
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : <p className="rounded-md border border-dashed px-4 py-3 text-sm text-muted-foreground">No earlier KPI ratings are available for this review.</p>}
      {isStructured && staffAssessment && Object.values(staffAssessment.section_comments ?? {}).some(Boolean) && <section className="grid gap-3 sm:grid-cols-2">{Object.entries(staffAssessment.section_comments ?? {}).filter(([, comment]) => !!comment).map(([key, comment]) => <div key={key} className="rounded-lg border bg-muted/20 p-4"><h3 className="text-sm font-semibold">{sectionCommentLabels[key] ?? "Staff comment"}</h3><FormattedChatMessage content={comment} className="mt-2 text-sm text-muted-foreground" /></div>)}</section>}
      {review.preceding_assessments.some((assessment) => assessment.stage !== "self") && <div className="space-y-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Earlier reviewer comments</h3>
            <p className="text-xs text-muted-foreground">Select a review to read its comment.</p>
          </div>
          <Badge variant="secondary">{review.preceding_assessments.filter((assessment) => assessment.stage !== "self").length} {review.preceding_assessments.filter((assessment) => assessment.stage !== "self").length === 1 ? "comment" : "comments"}</Badge>
        </div>
        <Accordion type="multiple" className="space-y-2">
          {review.preceding_assessments.filter((assessment) => assessment.stage !== "self").map((assessment) => <AccordionItem key={assessment.id} value={assessment.id} className="overflow-hidden rounded-lg border bg-card transition-colors data-open:border-primary/25 data-open:bg-muted/20">
            <AccordionTrigger className="items-center gap-3 px-4 py-3 hover:bg-muted/40 hover:no-underline">
              <span className="min-w-0 flex-1 space-y-1 text-left">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">{previousStageLabel(assessment.stage)}</Badge>
                  <span className="truncate text-sm font-medium text-foreground">{assessment.assessor_name || "Reviewer"}</span>
                </span>
                <span className="block text-xs font-normal text-muted-foreground">Submitted {formatAppraisalTime(assessment.submitted_at)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary">
                <MessageSquareText className="size-3.5" aria-hidden="true" />
                <span>Read comment</span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-4">
              <div className="mb-3 space-y-3 rounded-md bg-muted/50 px-4 py-3">
                {Object.entries(assessment.section_comments ?? {}).filter(([, comment]) => !!comment).map(([key, comment]) => <p key={key} className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground/90"><span className="font-medium">{sectionCommentLabels[key] ?? "Comment"}: </span>{comment}</p>)}
                {assessment.comment ? <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground/90">{assessment.comment}</p> : !Object.values(assessment.section_comments ?? {}).some(Boolean) && <p className="text-sm leading-6 text-muted-foreground">No comment provided.</p>}
              </div>
            </AccordionContent>
          </AccordionItem>)}
        </Accordion>
      </div>}
    </section>
    {!review.can_review ? <><p className="text-sm text-muted-foreground">{review.blocked_reason}</p>{review.assessment && <section className="space-y-2 rounded-lg border p-4"><div><h2 className="font-semibold">Your saved comment</h2><p className="text-xs text-muted-foreground">{review.assessment.submitted_at ? `Submitted ${formatAppraisalTime(review.assessment.submitted_at)}` : `Draft saved ${formatAppraisalTime(review.assessment.updated_at)}`}</p></div>{Object.entries(review.assessment.section_comments ?? {}).filter(([, comment]) => !!comment).map(([key, comment]) => <div key={key}><p className="text-xs font-medium text-muted-foreground">{sectionCommentLabels[key] ?? "Comment"}</p><p className="whitespace-pre-wrap break-words text-sm">{comment}</p></div>)}{review.assessment.comment && <p className="whitespace-pre-wrap break-words text-sm">{review.assessment.comment}</p>}</section>}</> : <>
      <form onSubmit={submit} noValidate className="space-y-6"><fieldset disabled={pending} className="min-w-0 space-y-6"><legend className="sr-only">Your review comment</legend>
        <div className="flex justify-end text-sm" aria-live="polite"><p className="text-muted-foreground">{dirty ? "Unsaved changes" : review.assessment ? `Draft saved ${formatAppraisalTime(review.assessment.updated_at)}` : "Not yet saved"}</p></div>
        {isStructured && <div id="appraisal-ratings" className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary/5 px-4 py-3"><div><p className="text-xs text-muted-foreground">Your current total</p><p className="text-lg font-semibold tabular-nums">{ownTotal} / {review.criteria.length * 5}</p></div><div className="text-right"><p className="text-xs text-muted-foreground">Your current average</p><p className="text-lg font-semibold tabular-nums">{ownAverage === null ? "—" : ownAverage.toFixed(2)} / 5 <span className="text-xs font-normal">({ownRatings.length}/{review.criteria.length} rated)</span></p></div></div>}
        <div id="tour-re-comments" className="space-y-4">
        {isStructured ? (isMp ? [{ key: "management_comment", label: "Management comment" }] : [{ key: "improvement_areas", label: "Improvement areas" }, { key: "recommendation", label: "Suggestion / recommendation" }, { key: "justification", label: "Justification" }]).map(({ key, label }) => <div key={key} className="space-y-2"><Label htmlFor={`review-section-${key}`}>{label} (required)</Label><Textarea id={`review-section-${key}`} required maxLength={5000} value={values.section_comments?.[key as keyof NonNullable<typeof values.section_comments>] ?? ""} onChange={(event) => { setValues((previous) => ({ ...previous, section_comments: { ...previous.section_comments, [key]: event.target.value } })); setError(""); }} /></div>) : <div className="space-y-2"><Label htmlFor="review-overall-comment">{isMp ? "Final comment (required)" : "Overall comment (required)"}</Label><Textarea id={`review-overall-comment`} required maxLength={5000} value={values.comment ?? ""} onChange={(event) => { setValues((previous) => ({ ...previous, comment: event.target.value })); setError(""); }} placeholder={isMp ? "Summarize performance and agreed development priorities." : "Summarize performance and any support or development needed."} /></div>}
        </div>
        <div id="tour-re-actions" className="space-y-3 border-t pt-4"><p className="text-sm text-muted-foreground">Your draft is private. {isMp ? "Completing this appraisal locks your assessment and saves the final result." : `Submitting locks your assessment and advances the appraisal to ${nextReviewer}.`}</p><div className="flex flex-wrap gap-3"><Button type="button" variant="outline" onClick={() => save.mutate(false)}>Save review draft</Button><Button type="submit">{isMp ? "Complete appraisal" : `Submit review to ${nextReviewer}`}</Button></div></div>
      </fieldset></form>
    </>}
    {pending && <p role="status" className="text-sm text-muted-foreground">{reload.isPending ? "Reloading saved review…" : save.variables ? "Submitting your assessment…" : "Saving your review draft…"}</p>}
    <AlertDialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{dialog === "discard" ? "Leave without saving?" : isMp ? "Complete this appraisal?" : `Submit this review to ${nextReviewer}?`}</AlertDialogTitle><AlertDialogDescription>{dialog === "discard" ? "Unsaved changes will be lost. Your last saved draft remains available." : isMp ? isStructured ? "Management’s ratings and comment will become the final result, and the appraisal will be marked complete." : "Your final comment will be saved, the staff KPI score retained, and the appraisal marked completed." : `Your review will be saved and sent to ${nextReviewer}. This review will become read-only.`}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={() => { if (dialog === "discard") router.push(review.period_id ? `/performance/reviews/periods/${review.period_id}` : `/performance/reviews?type=${review.type}`); else save.mutate(true); setDialog(null); }}>{dialog === "discard" ? "Leave without saving" : isMp ? "Complete appraisal" : "Submit review"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
