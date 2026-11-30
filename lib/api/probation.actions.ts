"use server";

import { revalidatePath } from "next/cache";
import { api } from "./client";
import { ExpectedActionError, type ActionResult } from "./action-result";
import { runAction } from "./run-action";

export type ConfirmationStatus = "on_probation" | "confirmed" | "extended";
export type ProbationType = "standard" | "custom";
export type ProbationStage = "1_month" | "3_months" | "6_months" | "1_year" | "custom";
export type ProbationStatus = "pending" | "extended" | "passed" | "failed" | "cancelled";
export type ProbationUrgency = "overdue" | "due_soon" | "upcoming" | "completed" | "cancelled";
export type ProbationEvaluationStatus = "pending_supervisor" | "pending_hr" | "completed";
export type ProbationFinalRecommendation =
  | "confirm_without_increment"
  | "confirm_with_increment"
  | "extend_probation"
  | "discontinue_employment";

export interface ProbationEvaluationSummary {
  id: string;
  status: ProbationEvaluationStatus;
  total_score: number | null;
  performance_band: string | null;
  supervisor_id: string | null;
  supervisor_name: string | null;
}

export interface ProbationCriterion {
  key: string;
  number: string;
  label: string;
  description: string;
}

export interface ProbationEvaluation {
  id: string;
  probation_record_id: string;
  user_id: string;
  supervisor_id: string | null;
  status: ProbationEvaluationStatus;
  criteria_definitions: ProbationCriterion[];
  ratings: Record<string, number>;
  total_score: number | null;
  performance_band: string | null;
  performance_band_label: string | null;
  supervisor_improvement_areas: string | null;
  supervisor_recommendation_notes: string | null;
  discussed_with_employee: boolean | null;
  discussion_date: string | null;
  supervisor_comments: string | null;
  final_recommendation: ProbationFinalRecommendation | null;
  extension_duration: string | null;
  final_recommendation_justification: string | null;
  supervisor_signed_name: string | null;
  supervisor_signed_designation: string | null;
  supervisor_submitted_at: string | null;
  hr_improvement_areas: string | null;
  hr_recommendation_notes: string | null;
  hr_comments: string | null;
  hr_decision: "pass" | "extend" | "fail" | "cancel" | null;
  hr_signed_name: string | null;
  hr_signed_designation: string | null;
  hr_submitted_at: string | null;
  employee: {
    id: string;
    staff_id: string;
    name: string;
    email: string;
    department: string | null;
    designation: string;
    date_joined: string | null;
    confirmation_status: ConfirmationStatus;
    gross_pay?: number | null;
    is_active?: boolean;
  } | null;
  supervisor: {
    id: string;
    name: string;
    designation: string;
  } | null;
  probation_record: ProbationRecord | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface SubmitSupervisorEvaluationInput {
  ratings: Record<string, number>;
  supervisor_improvement_areas?: string;
  supervisor_recommendation_notes?: string;
  discussed_with_employee: boolean;
  discussion_date?: string | null;
  supervisor_comments?: string;
}

export interface SubmitHrEvaluationInput {
  hr_improvement_areas?: string;
  hr_recommendation_notes?: string;
  hr_comments?: string;
  final_recommendation: ProbationFinalRecommendation;
  extension_duration?: string;
  final_recommendation_justification: string;
  hr_decision?: "pass" | "extend" | "fail" | "cancel";
  new_end_date?: string;
  notify_staff?: boolean;
  apply_salary_increment?: boolean;
  new_gross_pay?: number;
  extension_mode?: "extend_current" | "create_custom";
  custom_probation_title?: string;
  deactivate_employee?: boolean;
  exit_date?: string;
  exit_reason?: string;
}

export interface ProbationUserSummary {
  id: string;
  staff_id: string;
  name: string;
  email: string;
  department: string | null;
  image_url: string | null;
  date_joined: string | null;
  confirmation_status: ConfirmationStatus;
  confirmed_at: string | null;
  is_active?: boolean;
}

export interface ProbationRecord {
  id: string;
  user_id: string;
  type: ProbationType;
  stage: ProbationStage;
  title: string;
  reason: string | null;
  start_date: string;
  end_date: string;
  original_end_date: string | null;
  status: ProbationStatus;
  urgency: ProbationUrgency;
  days_remaining: number | null;
  is_open: boolean;
  is_reached: boolean;
  outcome_notes: string | null;
  reviewed_at: string | null;
  last_reminded_at: string | null;
  last_reminder_stage: string | null;
  reviewer: { id: string; name: string } | null;
  creator: { id: string; name: string } | null;
  evaluation?: ProbationEvaluationSummary | null;
  user: ProbationUserSummary | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface ProbationEventItem {
  id: string;
  probation_record_id: string;
  record_title: string | null;
  record_type: ProbationType | null;
  event_type: string;
  summary: string;
  details: Record<string, unknown> | null;
  actor: { id: string; name: string } | null;
  created_at: string;
}

export interface ProbationStats {
  active_on_probation: number;
  due_within_14_days: number;
  overdue: number;
  active_custom: number;
  confirmed_staff: number;
}

export interface ProbationDashboardData {
  stats: ProbationStats;
  departments: string[];
  records: ProbationRecord[];
}

export interface UserProbationSummary {
  user: ProbationUserSummary;
  confirmation_status: ConfirmationStatus;
  confirmed_at: string | null;
  can_confirm: boolean;
  date_joined: string | null;
  standard_records: ProbationRecord[];
  custom_records: ProbationRecord[];
  active_custom_count: number;
  next_due_record: ProbationRecord | null;
  history: ProbationEventItem[];
}

export interface ProbationFilters {
  tab?: "active" | "custom" | "history";
  stage?: string;
  urgency?: string;
  department?: string;
  search?: string;
}

export interface CreateCustomProbationInput {
  user_id: string;
  title: string;
  reason?: string;
  start_date: string;
  end_date: string;
  notify_staff?: boolean;
}

export interface ReviewProbationInput {
  action: "pass" | "extend" | "fail" | "cancel";
  outcome_notes?: string;
  new_end_date?: string;
  notify_staff?: boolean;
}

export async function getMyProbation(): Promise<ActionResult<UserProbationSummary>> {
  return runAction(async () => {
    const result = await api.get<{ code: string; data: UserProbationSummary }>("/api/probation/my");
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "getMyProbation");
}

export async function getProbationDashboard(
  filters: ProbationFilters = {},
): Promise<ActionResult<ProbationDashboardData>> {
  return runAction(async () => {
    const params = new URLSearchParams();
    if (filters.tab) params.set("tab", filters.tab);
    if (filters.stage && filters.stage !== "all") params.set("stage", filters.stage);
    if (filters.urgency && filters.urgency !== "all") params.set("urgency", filters.urgency);
    if (filters.department && filters.department !== "all") params.set("department", filters.department);
    if (filters.search) params.set("search", filters.search);

    const qs = params.toString();
    const result = await api.get<{ code: string; data: ProbationDashboardData }>(
      `/api/hr/probation${qs ? `?${qs}` : ""}`,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "getProbationDashboard");
}

export async function getUserProbationHistory(userId: string): Promise<ActionResult<UserProbationSummary>> {
  return runAction(async () => {
    const result = await api.get<{ code: string; data: UserProbationSummary }>(
      `/api/hr/probation/users/${userId}`,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "getUserProbationHistory");
}

export async function createCustomProbation(
  data: CreateCustomProbationInput,
): Promise<ActionResult<ProbationRecord>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationRecord }>("/api/hr/probation/custom", data);
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/my/profile");
    return result.data.data;
  }, "createCustomProbation");
}

export async function reviewProbationRecord(
  recordId: string,
  data: ReviewProbationInput,
): Promise<ActionResult<ProbationRecord>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationRecord }>(
      `/api/hr/probation/${recordId}/review`,
      data,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/hr/employees");
    revalidatePath("/my/profile");
    return result.data.data;
  }, "reviewProbationRecord");
}

export async function confirmEmployee(
  userId: string,
  notes?: string,
): Promise<ActionResult<ProbationRecord>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationRecord }>(
      `/api/hr/probation/users/${userId}/confirm`,
      { notes },
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/hr/employees");
    revalidatePath("/my/profile");
    return result.data.data;
  }, "confirmEmployee");
}

export async function syncProbationRecords(): Promise<
  ActionResult<{ confirmed: number; seeded: number; auto_passed?: number; skipped: number }>
> {
  return runAction(async () => {
    const result = await api.post<{
      code: string;
      data: { confirmed: number; seeded: number; auto_passed?: number; skipped: number };
    }>("/api/hr/probation/sync");
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/hr/employees");
    return result.data.data;
  }, "syncProbationRecords");
}

export async function triggerProbationReminders(): Promise<
  ActionResult<{ sent: number; errors: number }>
> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: { sent: number; errors: number } }>(
      "/api/hr/probation/send-reminders",
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "triggerProbationReminders");
}

export async function getSupervisorProbationEvaluations(
  status?: string,
): Promise<ActionResult<ProbationEvaluation[]>> {
  return runAction(async () => {
    const qs = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    const result = await api.get<{ code: string; data: ProbationEvaluation[] }>(
      `/api/probation-evaluations/supervisor${qs}`,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "getSupervisorProbationEvaluations");
}

export async function getProbationEvaluation(
  evaluationId: string,
): Promise<ActionResult<ProbationEvaluation>> {
  return runAction(async () => {
    const result = await api.get<{ code: string; data: ProbationEvaluation }>(
      `/api/probation-evaluations/${evaluationId}`,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    return result.data.data;
  }, "getProbationEvaluation");
}

export async function initiateProbationEvaluation(
  recordId: string,
  supervisorId?: string,
): Promise<ActionResult<ProbationEvaluation>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationEvaluation }>(
      `/api/hr/probation/${recordId}/evaluation`,
      supervisorId ? { supervisor_id: supervisorId } : {},
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/performance/probation");
    return result.data.data;
  }, "initiateProbationEvaluation");
}

export async function submitSupervisorEvaluation(
  evaluationId: string,
  payload: SubmitSupervisorEvaluationInput,
): Promise<ActionResult<ProbationEvaluation>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationEvaluation }>(
      `/api/probation-evaluations/${evaluationId}/supervisor-submit`,
      payload,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/performance/probation");
    revalidatePath(`/hr/probation/evaluations/${evaluationId}`);
    return result.data.data;
  }, "submitSupervisorEvaluation");
}

export async function submitHrEvaluationReview(
  evaluationId: string,
  payload: SubmitHrEvaluationInput,
): Promise<ActionResult<ProbationEvaluation>> {
  return runAction(async () => {
    const result = await api.post<{ code: string; data: ProbationEvaluation }>(
      `/api/hr/probation/evaluations/${evaluationId}/hr-submit`,
      payload,
    );
    if (!result.success) {
      throw new ExpectedActionError(result.error.error, result.error.code);
    }
    revalidatePath("/hr/probation");
    revalidatePath("/hr/employees");
    revalidatePath("/performance/probation");
    revalidatePath(`/hr/probation/evaluations/${evaluationId}`);
    revalidatePath("/my/profile");
    return result.data.data;
  }, "submitHrEvaluationReview");
}
