"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, format } from "date-fns";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  submitHrEvaluationReview,
  submitSupervisorEvaluation,
  type ProbationEvaluation,
  type ProbationFinalRecommendation,
} from "@/lib/api/probation";
import { cn } from "@/lib/utils";

const RATING_SCALE = [
  { value: 1, label: "Unsatisfactory", range: "< 50%" },
  { value: 2, label: "Requires Improvement", range: "50–69%" },
  { value: 3, label: "Met Expectations", range: "70–80%" },
  { value: 4, label: "Exceeded Expectations", range: "81–90%" },
  { value: 5, label: "Exceptional", range: "> 90%" },
];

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

function bandFromScore(score: number): { key: string; label: string; colorClass: string } {
  if (score < 20) {
    return {
      key: "unsatisfactory",
      label: "Unsatisfactory (< 20)",
      colorClass: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
    };
  }
  if (score <= 29) {
    return {
      key: "requires_improvement",
      label: "Requires Improvement (20–29)",
      colorClass: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
    };
  }
  if (score <= 39) {
    return {
      key: "met_expectations",
      label: "Met Expectations (30–39)",
      colorClass: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
    };
  }
  if (score <= 44) {
    return {
      key: "exceeded_expectations",
      label: "Exceeded Expectations (40–44)",
      colorClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
    };
  }
  return {
    key: "exceptional",
    label: "Exceptional (45–50)",
    colorClass: "bg-emerald-600 text-white",
  };
}

interface EvaluationFormClientProps {
  initialEvaluation: ProbationEvaluation;
  currentUserId: string;
  isHrOrSuper: boolean;
}

export function EvaluationFormClient({
  initialEvaluation,
  currentUserId,
  isHrOrSuper,
}: EvaluationFormClientProps) {
  const [evaluation, setEvaluation] = useState<ProbationEvaluation>(initialEvaluation);

  // Supervisor section state
  const [ratings, setRatings] = useState<Record<string, number>>(
    () => ({ ...(initialEvaluation.ratings || {}) }),
  );
  const [supImprovementAreas, setSupImprovementAreas] = useState(
    initialEvaluation.supervisor_improvement_areas || "",
  );
  const [supRecommendationNotes, setSupRecommendationNotes] = useState(
    initialEvaluation.supervisor_recommendation_notes || "",
  );
  const [discussed, setDiscussed] = useState<boolean>(
    initialEvaluation.discussed_with_employee ?? true,
  );
  const [discussionDate, setDiscussionDate] = useState(
    initialEvaluation.discussion_date || format(new Date(), "yyyy-MM-dd"),
  );
  const [supComments, setSupComments] = useState(
    initialEvaluation.supervisor_comments || "",
  );
  const [submittingSupervisor, setSubmittingSupervisor] = useState(false);

  // HR section state
  const [hrImprovementAreas, setHrImprovementAreas] = useState(
    initialEvaluation.hr_improvement_areas || "",
  );
  const [hrRecommendationNotes, setHrRecommendationNotes] = useState(
    initialEvaluation.hr_recommendation_notes || "",
  );
  const [hrComments, setHrComments] = useState(initialEvaluation.hr_comments || "");
  const defaultRecommendation: ProbationFinalRecommendation =
    initialEvaluation.final_recommendation ||
    (initialEvaluation.probation_record?.is_reached
      ? "confirm_without_increment"
      : "extend_probation");
  const [finalRecommendation, setFinalRecommendation] = useState<ProbationFinalRecommendation>(
    defaultRecommendation,
  );
  const [extensionDuration, setExtensionDuration] = useState(
    initialEvaluation.extension_duration || "",
  );
  const [justification, setJustification] = useState(
    initialEvaluation.final_recommendation_justification || "",
  );
  const hrDecision: "pass" | "extend" | "fail" =
    finalRecommendation === "extend_probation"
      ? "extend"
      : finalRecommendation === "discontinue_employment"
        ? "fail"
        : "pass";
  const suggestedEndDate = useMemo(() => {
    const endStr = initialEvaluation.probation_record?.end_date;
    const base = endStr ? new Date(`${endStr}T00:00:00`) : new Date();
    return Number.isNaN(base.getTime())
      ? format(addDays(new Date(), 30), "yyyy-MM-dd")
      : format(addDays(base, 30), "yyyy-MM-dd");
  }, [initialEvaluation.probation_record?.end_date]);
  const [newEndDate, setNewEndDate] = useState(suggestedEndDate);
  const [notifyStaff, setNotifyStaff] = useState(true);
  const [newGrossPay, setNewGrossPay] = useState(
    initialEvaluation.employee?.gross_pay != null
      ? String(initialEvaluation.employee.gross_pay)
      : "",
  );
  const [extensionMode, setExtensionMode] = useState<"extend_current" | "create_custom">(
    "create_custom",
  );
  const [customProbationTitle, setCustomProbationTitle] = useState(
    initialEvaluation.probation_record?.title
      ? `Extended Probation: ${initialEvaluation.probation_record.title}`
      : "Extended Custom Probation",
  );
  const [deactivateEmployee, setDeactivateEmployee] = useState(true);
  const [exitDate, setExitDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [exitReason, setExitReason] = useState("");
  const [submittingHr, setSubmittingHr] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const canEditSupervisor =
    evaluation.status === "pending_supervisor" &&
    (isHrOrSuper || evaluation.supervisor_id === currentUserId);

  const canEditHr = isHrOrSuper && evaluation.status === "pending_hr";

  const ratedCount = evaluation.criteria_definitions.filter(
    (c) => typeof ratings[c.key] === "number" && ratings[c.key] >= 1 && ratings[c.key] <= 5,
  ).length;

  const liveScore = evaluation.criteria_definitions.reduce(
    (sum, c) => sum + (Number(ratings[c.key]) || 0),
    0,
  );
  const displayScore =
    evaluation.status === "pending_supervisor" ? liveScore : (evaluation.total_score ?? liveScore);
  const bandInfo = bandFromScore(displayScore);

  const record = evaluation.probation_record;
  const canPassMilestone = record ? record.is_reached : true;

  const minExtendedDate = (() => {
    if (extensionMode === "create_custom") {
      return format(new Date(), "yyyy-MM-dd");
    }
    if (!record?.end_date) return undefined;
    const parsed = new Date(`${record.end_date}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? undefined : format(addDays(parsed, 1), "yyyy-MM-dd");
  })();

  async function handleSupervisorSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (ratedCount < evaluation.criteria_definitions.length) {
      toast.error("Please select a whole-number rating (1–5) for all 10 evaluation criteria.");
      return;
    }
    if (discussed && !discussionDate) {
      toast.error("Please enter the date of discussion with the employee.");
      return;
    }

    setSubmittingSupervisor(true);
    try {
      const updated = await submitSupervisorEvaluation(evaluation.id, {
        ratings,
        supervisor_improvement_areas: supImprovementAreas.trim() || undefined,
        supervisor_recommendation_notes: supRecommendationNotes.trim() || undefined,
        discussed_with_employee: discussed,
        discussion_date: discussed ? discussionDate : null,
        supervisor_comments: supComments.trim() || undefined,
      });
      setEvaluation(updated);
      toast.success("Supervisor evaluation submitted to HR.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit supervisor evaluation.",
      );
    } finally {
      setSubmittingSupervisor(false);
    }
  }

  async function handleHrSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (hrDecision === "pass" && !canPassMilestone) {
      toast.error(
        `This milestone cannot be passed before its due date (${formatDate(record?.end_date)}).`,
      );
      return;
    }
    if (finalRecommendation === "confirm_with_increment") {
      const parsedPay = Number(newGrossPay);
      if (!newGrossPay.trim() || Number.isNaN(parsedPay) || parsedPay < 0) {
        toast.error("Enter a valid new gross salary amount.");
        return;
      }
    }
    if (finalRecommendation === "extend_probation") {
      if (!extensionDuration.trim()) {
        toast.error("Please specify the extension duration (e.g. 1 Month, 2 Weeks).");
        return;
      }
      if (!newEndDate || (minExtendedDate && newEndDate < minExtendedDate)) {
        toast.error(
          extensionMode === "create_custom"
            ? "Select an end date on or after today."
            : "Select a new end date after the current due date.",
        );
        return;
      }
    }
    if (!justification.trim()) {
      toast.error("Please enter a justification for the final recommendation.");
      return;
    }
    if (finalRecommendation === "discontinue_employment" && deactivateEmployee) {
      if (!exitDate) {
        toast.error("Please select an exit date.");
        return;
      }
      if (exitReason.trim().length < 20) {
        toast.error("Exit reason must be at least 20 characters.");
        return;
      }
    }

    setSubmittingHr(true);
    try {
      const updated = await submitHrEvaluationReview(evaluation.id, {
        hr_improvement_areas: hrImprovementAreas.trim() || undefined,
        hr_recommendation_notes: hrRecommendationNotes.trim() || undefined,
        hr_comments: hrComments.trim() || undefined,
        final_recommendation: finalRecommendation,
        extension_duration:
          finalRecommendation === "extend_probation" ? extensionDuration.trim() : undefined,
        final_recommendation_justification: justification.trim(),
        hr_decision: hrDecision,
        new_end_date: finalRecommendation === "extend_probation" ? newEndDate : undefined,
        extension_mode: finalRecommendation === "extend_probation" ? extensionMode : undefined,
        custom_probation_title:
          finalRecommendation === "extend_probation" && extensionMode === "create_custom"
            ? customProbationTitle.trim() || undefined
            : undefined,
        apply_salary_increment: finalRecommendation === "confirm_with_increment",
        new_gross_pay:
          finalRecommendation === "confirm_with_increment" ? Number(newGrossPay) : undefined,
        deactivate_employee:
          finalRecommendation === "discontinue_employment" ? deactivateEmployee : undefined,
        exit_date:
          finalRecommendation === "discontinue_employment" && deactivateEmployee
            ? exitDate
            : undefined,
        exit_reason:
          finalRecommendation === "discontinue_employment" && deactivateEmployee
            ? exitReason.trim()
            : undefined,
        notify_staff: notifyStaff,
      });
      setEvaluation(updated);
      toast.success("HR probation evaluation finalized.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to finalize HR review.",
      );
    } finally {
      setSubmittingHr(false);
    }
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      const [{ pdf }, { ProbationEvaluationPdfDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/pdf/probation-evaluation-pdf"),
      ]);

      const snapshot: ProbationEvaluation = {
        ...evaluation,
        ratings: canEditSupervisor ? ratings : evaluation.ratings,
        total_score: canEditSupervisor ? liveScore : evaluation.total_score,
        performance_band: canEditSupervisor ? bandInfo.key : evaluation.performance_band,
        supervisor_improvement_areas: canEditSupervisor
          ? supImprovementAreas || null
          : evaluation.supervisor_improvement_areas,
        supervisor_recommendation_notes: canEditSupervisor
          ? supRecommendationNotes || null
          : evaluation.supervisor_recommendation_notes,
        discussed_with_employee: canEditSupervisor
          ? discussed
          : evaluation.discussed_with_employee,
        discussion_date: canEditSupervisor
          ? (discussed ? discussionDate : null)
          : evaluation.discussion_date,
        supervisor_comments: canEditSupervisor
          ? supComments || null
          : evaluation.supervisor_comments,
        final_recommendation: canEditHr
          ? finalRecommendation
          : evaluation.final_recommendation,
        extension_duration: canEditHr
          ? (finalRecommendation === "extend_probation" ? extensionDuration || null : null)
          : evaluation.extension_duration,
        final_recommendation_justification: canEditHr
          ? justification || null
          : evaluation.final_recommendation_justification,
        hr_improvement_areas: canEditHr
          ? hrImprovementAreas || null
          : evaluation.hr_improvement_areas,
        hr_recommendation_notes: canEditHr
          ? hrRecommendationNotes || null
          : evaluation.hr_recommendation_notes,
        hr_comments: canEditHr ? hrComments || null : evaluation.hr_comments,
      };

      const logoUrl = `${window.location.origin}/aspom-logo.png`;
      const blob = await pdf(
        <ProbationEvaluationPdfDocument evaluation={snapshot} logoUrl={logoUrl} />,
      ).toBlob();

      const safeName = (evaluation.employee?.name || "Employee").replace(/\s+/g, "_");
      const safeStage = (record?.stage || "evaluation").replace(/\s+/g, "_");
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `Probation_Evaluation_${safeName}_${safeStage}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);

      toast.success("Probationary evaluation PDF downloaded.");
    } catch (error) {
      console.error("Probation evaluation PDF generation failed:", error);
      toast.error("Failed to generate PDF document.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <div className="flex w-full flex-1 flex-col gap-6 pb-12 print:p-0">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" asChild>
            <Link href={isHrOrSuper ? "/hr/probation" : "/performance/probation"}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Probationary Performance Evaluation
            </h1>
            <p className="text-xs text-muted-foreground">
              {record?.title || "Probation Review"} · Due {formatDate(record?.end_date)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {evaluation.status === "pending_supervisor" ? (
            <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Pending Supervisor Evaluation
            </Badge>
          ) : evaluation.status === "pending_hr" ? (
            <Badge className="bg-blue-600 text-white hover:bg-blue-600">
              Pending HR Review
            </Badge>
          ) : (
            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
              Completed
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
          >
            {downloadingPdf ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1.5 h-4 w-4" />
            )}
            Download PDF
          </Button>
        </div>
      </div>

      {/* Employee Information */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Employee Information</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Employee Name</dt>
              <dd className="mt-0.5 font-semibold">{evaluation.employee?.name || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Staff ID</dt>
              <dd className="mt-0.5 font-semibold">{evaluation.employee?.staff_id || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Designation</dt>
              <dd className="mt-0.5 font-medium">{evaluation.employee?.designation || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Department</dt>
              <dd className="mt-0.5 font-medium">{evaluation.employee?.department || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Date of Joining</dt>
              <dd className="mt-0.5 font-medium">{formatDate(evaluation.employee?.date_joined)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Review / Confirmation Due Date</dt>
              <dd className="mt-0.5 font-medium">{formatDate(record?.end_date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Assessor / Supervisor</dt>
              <dd className="mt-0.5 font-medium">{evaluation.supervisor?.name || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Assessor&apos;s Designation</dt>
              <dd className="mt-0.5 font-medium">{evaluation.supervisor?.designation || "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Section 1 & 2: Supervisor Assessment */}
      <form onSubmit={handleSupervisorSubmit} className="w-full space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Section 1: Performance Rating &amp; Scoring Criteria
                </CardTitle>
                <CardDescription>
                  Whole numbers only (1–5). Score automatically calculates out of 50.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  Total Score: {displayScore} / 50
                </span>
                <Badge className={bandInfo.colorClass}>{bandInfo.label}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3 text-xs sm:grid-cols-5">
              {RATING_SCALE.map((item) => (
                <div key={item.value} className="space-y-0.5">
                  <p className="font-semibold">
                    {item.value} = {item.label}
                  </p>
                  <p className="text-muted-foreground">{item.range}</p>
                </div>
              ))}
            </div>

            <div className="divide-y rounded-md border">
              {evaluation.criteria_definitions.map((criterion) => {
                const selected = ratings[criterion.key];
                return (
                  <div
                    key={criterion.key}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">
                        <span className="mr-2 font-mono text-xs text-muted-foreground">
                          {criterion.number}
                        </span>
                        {criterion.label}
                      </p>
                      {criterion.description && (
                        <p className="pl-6 text-xs text-muted-foreground">
                          {criterion.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pl-6 sm:pl-0">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          disabled={!canEditSupervisor || submittingSupervisor}
                          onClick={() =>
                            setRatings((prev) => ({ ...prev, [criterion.key]: num }))
                          }
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-md border text-sm font-semibold transition-colors",
                            selected === num
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-foreground hover:bg-muted",
                            (!canEditSupervisor || submittingSupervisor) &&
                              "cursor-default opacity-80",
                          )}
                          aria-label={`${criterion.label}: ${num}`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Section 2: Recommendation &amp; Comments by Assessor / Supervisor
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-improvement-areas">Improvement Areas</Label>
                <Textarea
                  id="sup-improvement-areas"
                  rows={4}
                  placeholder="List areas where the staff member needs improvement..."
                  value={supImprovementAreas}
                  onChange={(e) => setSupImprovementAreas(e.target.value)}
                  disabled={!canEditSupervisor || submittingSupervisor}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-recommendation-notes">Suggestion / Recommendation</Label>
                <Textarea
                  id="sup-recommendation-notes"
                  rows={4}
                  placeholder="Actionable suggestions or recommendations..."
                  value={supRecommendationNotes}
                  onChange={(e) => setSupRecommendationNotes(e.target.value)}
                  disabled={!canEditSupervisor || submittingSupervisor}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-md border bg-muted/20 p-3.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="discussed-switch" className="text-sm font-medium">
                    Communicated to employee through a discussion?
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Confirm whether this assessment has been discussed with the staff member.
                  </p>
                </div>
                <Switch
                  id="discussed-switch"
                  checked={discussed}
                  onCheckedChange={setDiscussed}
                  disabled={!canEditSupervisor || submittingSupervisor}
                />
              </div>
              {discussed && (
                <div className="space-y-1.5">
                  <Label htmlFor="discussion-date">Date of Discussion</Label>
                  <Input
                    id="discussion-date"
                    type="date"
                    value={discussionDate}
                    onChange={(e) => setDiscussionDate(e.target.value)}
                    disabled={!canEditSupervisor || submittingSupervisor}
                    required={discussed}
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-comments">Comments by Assessor / Supervisor</Label>
              <Textarea
                id="sup-comments"
                rows={3}
                placeholder="Overall assessment comments..."
                value={supComments}
                onChange={(e) => setSupComments(e.target.value)}
                disabled={!canEditSupervisor || submittingSupervisor}
              />
            </div>

            {evaluation.supervisor_submitted_at ? (
              <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                Signed by{" "}
                <span className="font-semibold text-foreground">
                  {evaluation.supervisor_signed_name}
                </span>{" "}
                ({evaluation.supervisor_signed_designation}) on{" "}
                {formatDateTime(evaluation.supervisor_submitted_at)}
              </div>
            ) : canEditSupervisor ? (
              <div className="flex justify-end pt-2 print:hidden">
                <Button type="submit" disabled={submittingSupervisor}>
                  {submittingSupervisor ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="mr-2 h-4 w-4" />
                      Submit Supervisor Evaluation
                    </>
                  )}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </form>

      {/* Section 3: HR Review & Final Sign-Off */}
      {isHrOrSuper && (
        <form onSubmit={handleHrSubmit} className="w-full">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Section 3: Human Resource Department Review &amp; Final Decision
              </CardTitle>
              <CardDescription>
                HR is the final step. Submitting this section closes the evaluation and applies the outcome to the probation tracker.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {evaluation.status === "pending_supervisor" && (
                <Alert>
                  <AlertTitle>Awaiting Supervisor Evaluation</AlertTitle>
                  <AlertDescription>
                    Submit Section 1 &amp; 2 above first (either by the assigned supervisor or by HR acting as assessor) before finalizing HR review.
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="hr-improvement-areas">
                    HR Recommendation: Improvement Areas
                  </Label>
                  <Textarea
                    id="hr-improvement-areas"
                    rows={4}
                    placeholder="Document HR improvement areas..."
                    value={hrImprovementAreas}
                    onChange={(e) => setHrImprovementAreas(e.target.value)}
                    disabled={!canEditHr || submittingHr}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hr-recommendation-notes">
                    HR Suggestion / Recommendation
                  </Label>
                  <Textarea
                    id="hr-recommendation-notes"
                    rows={4}
                    placeholder="Document HR suggestions and action items..."
                    value={hrRecommendationNotes}
                    onChange={(e) => setHrRecommendationNotes(e.target.value)}
                    disabled={!canEditHr || submittingHr}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hr-comments">
                  Comments by Head of Human Resources Department
                </Label>
                <Textarea
                  id="hr-comments"
                  rows={3}
                  placeholder="Final HR comments and decision notes..."
                  value={hrComments}
                  onChange={(e) => setHrComments(e.target.value)}
                  disabled={!canEditHr || submittingHr}
                />
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-semibold">
                  Final Recommendation (Confidential — Not shown to appraisee)
                </Label>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="final-recommendation">Recommendation</Label>
                    <Select
                      value={finalRecommendation}
                      onValueChange={(v) =>
                        setFinalRecommendation(v as ProbationFinalRecommendation)
                      }
                      disabled={!canEditHr || submittingHr}
                    >
                      <SelectTrigger id="final-recommendation" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem
                          value="confirm_without_increment"
                          disabled={!canPassMilestone}
                        >
                          Confirmation Without Increment
                          {!canPassMilestone ? ` (Due ${formatDate(record?.end_date)})` : ""}
                        </SelectItem>
                        <SelectItem
                          value="confirm_with_increment"
                          disabled={!canPassMilestone}
                        >
                          Confirmation With Increment
                          {!canPassMilestone ? ` (Due ${formatDate(record?.end_date)})` : ""}
                        </SelectItem>
                        <SelectItem value="extend_probation">
                          Extending Probationary Period
                        </SelectItem>
                        <SelectItem value="discontinue_employment">
                          Discontinuation of Employment
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    {!canPassMilestone && (
                      <p className="text-xs text-amber-600">
                        Confirmation unlocks on {formatDate(record?.end_date)}. You can extend probation or record HR feedback until then.
                      </p>
                    )}
                  </div>

                  {finalRecommendation === "extend_probation" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="extension-duration">
                        Extending Probationary Period For
                      </Label>
                      <Input
                        id="extension-duration"
                        placeholder="e.g. 1 Month, 2 Weeks, 3 Months"
                        value={extensionDuration}
                        onChange={(e) => setExtensionDuration(e.target.value)}
                        disabled={!canEditHr || submittingHr}
                        required
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="final-justification">
                    Justification for Final Recommendation
                  </Label>
                  <Textarea
                    id="final-justification"
                    rows={3}
                    placeholder="Provide justification for your recommendation..."
                    value={justification}
                    onChange={(e) => setJustification(e.target.value)}
                    disabled={!canEditHr || submittingHr}
                    required
                  />
                </div>
              </div>

              {canEditHr && finalRecommendation === "confirm_with_increment" && (
                <div className="space-y-3 rounded-lg border p-3.5">
                  <div className="space-y-0.5">
                    <Label htmlFor="hr-new-gross-pay" className="text-sm font-medium">
                      New Gross Pay (₦)
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Updates the staff member&apos;s gross pay directly in the portal and payroll.
                      {evaluation.employee?.gross_pay != null
                        ? ` Current gross pay: ₦${evaluation.employee.gross_pay.toLocaleString()}`
                        : ""}
                    </p>
                  </div>
                  <Input
                    id="hr-new-gross-pay"
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="e.g. 250000"
                    value={newGrossPay}
                    onChange={(e) => setNewGrossPay(e.target.value)}
                    disabled={submittingHr}
                    className="sm:max-w-xs"
                    required
                  />
                </div>
              )}

              {canEditHr && finalRecommendation === "extend_probation" && (
                <div className="grid grid-cols-1 gap-4 rounded-lg border p-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="hr-extension-mode">Extension Behavior</Label>
                    <Select
                      value={extensionMode}
                      onValueChange={(v) =>
                        setExtensionMode(v as "extend_current" | "create_custom")
                      }
                      disabled={submittingHr}
                    >
                      <SelectTrigger id="hr-extension-mode" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="create_custom">
                          Create a Custom Probation Period
                        </SelectItem>
                        <SelectItem value="extend_current">
                          Extend Current Milestone Due Date
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hr-new-end-date">
                      {extensionMode === "create_custom"
                        ? "Custom Probation End Date"
                        : "New End Date"}
                    </Label>
                    <Input
                      id="hr-new-end-date"
                      type="date"
                      value={newEndDate}
                      min={minExtendedDate}
                      onChange={(e) => setNewEndDate(e.target.value)}
                      disabled={submittingHr}
                      required
                    />
                  </div>
                  {extensionMode === "create_custom" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="hr-custom-probation-title">
                        Custom Probation Title
                      </Label>
                      <Input
                        id="hr-custom-probation-title"
                        value={customProbationTitle}
                        onChange={(e) => setCustomProbationTitle(e.target.value)}
                        placeholder="e.g. 2-Week Performance Watch"
                        maxLength={160}
                        disabled={submittingHr}
                      />
                    </div>
                  )}
                </div>
              )}

              {canEditHr && finalRecommendation === "discontinue_employment" && (
                <div className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <Label htmlFor="hr-deactivate-staff" className="text-sm font-medium">
                        Deactivate staff account &amp; restrict company email
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Marks employment as terminated, revokes login sessions, restricts company mailbox, and alerts Admin for asset clearance.
                      </p>
                    </div>
                    <Switch
                      id="hr-deactivate-staff"
                      checked={deactivateEmployee}
                      onCheckedChange={setDeactivateEmployee}
                      disabled={submittingHr || evaluation.employee?.is_active === false}
                    />
                  </div>
                  {deactivateEmployee && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="hr-exit-date">Exit Date</Label>
                        <Input
                          id="hr-exit-date"
                          type="date"
                          value={exitDate}
                          onChange={(e) => setExitDate(e.target.value)}
                          disabled={submittingHr}
                          required
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="hr-exit-reason">
                          Termination / Exit Reason (min 20 characters)
                        </Label>
                        <Textarea
                          id="hr-exit-reason"
                          rows={2}
                          placeholder="State the reason for discontinuation of employment..."
                          value={exitReason}
                          onChange={(e) => setExitReason(e.target.value)}
                          disabled={submittingHr}
                          required
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {canEditHr &&
                ((hrDecision === "pass" && record?.stage === "6_months") ||
                  (hrDecision === "extend" && extensionMode === "create_custom")) && (
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="hr-notify-staff" className="text-sm font-medium">
                      {hrDecision === "extend"
                        ? "Notify staff member of custom probation"
                        : "Notify staff member of confirmation"}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Send email and push alert to the employee.
                    </p>
                  </div>
                  <Switch
                    id="hr-notify-staff"
                    checked={notifyStaff}
                    onCheckedChange={setNotifyStaff}
                    disabled={submittingHr}
                  />
                </div>
              )}

              {evaluation.hr_submitted_at ? (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
                  Finalized by{" "}
                  <span className="font-semibold">{evaluation.hr_signed_name}</span> (
                  {evaluation.hr_signed_designation}) on{" "}
                  {formatDateTime(evaluation.hr_submitted_at)} · Decision:{" "}
                  <span className="font-semibold uppercase">{evaluation.hr_decision}</span>
                </div>
              ) : canEditHr ? (
                <div className="flex justify-end pt-2 print:hidden">
                  <Button type="submit" disabled={submittingHr}>
                    {submittingHr ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Finalizing...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Finalize HR Evaluation
                      </>
                    )}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
