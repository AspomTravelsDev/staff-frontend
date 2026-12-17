"use server";

import { revalidatePath } from "next/cache";
import { api } from "./client";

export type ExitNoticeType = "2_weeks" | "1_month" | "immediate_no_pay" | "not_applicable";
export type ExitCategory = "voluntary" | "involuntary";
export type ExitClearanceStatus = "pending" | "cleared" | "declined";
export type ExitAssetStatus = "pending" | "returned" | "damaged" | "missing" | "not_applicable";

export interface ExitInterviewAnswers {
  q1_primary_reasons?: string;
  q2_satisfying_aspect?: "yes" | "no" | "";
  q2_details?: string;
  q3_frustrations?: [string, string, string];
  q4_policies_difficult?: string;
  q5_supervisor_support?: string;
  q6_consider_returning?: string;
  q7_recommend_friend?: string;
  q8_prevent_leaving?: string;
  q9_improve_role?: string;
}

export interface FinanceObligationItem {
  source?: string;
  source_id?: string;
  description: string;
  amount: number;
  settled?: boolean;
}

export interface IctChecklistItem {
  key: string;
  label: string;
  status: ExitAssetStatus;
  notes?: string;
  estimated_cost?: number;
}

export interface HrChecklistItem {
  key: string;
  label: string;
  status: ExitAssetStatus;
  notes?: string;
}

export interface GadgetChecklistMap {
  screen?: string;
  charger?: string;
  buttons?: string;
  battery?: string;
  ports?: string;
  cameraMic?: string;
  overall?: string;
}

export interface AssignedGadgetSummary {
  assignment_id: number | null;
  inventory_item_id: number;
  name: string;
  category?: string | null;
  asset_tag?: string | null;
  serial_number?: string | null;
  status: string;
  assigned_condition_rating?: string | null;
  assigned_condition_details?: string | null;
  assigned_checklist?: GadgetChecklistMap | null;
  assigned_at?: string | null;
  return_condition_rating?: string | null;
  return_condition_details?: string | null;
  return_checklist?: GadgetChecklistMap | null;
  officer_notes?: string | null;
  damage_assessment_fee: number;
}

export interface ExitCaseUser {
  id: string;
  staff_id?: string | null;
  name: string;
  email: string;
  personal_email?: string | null;
  phone?: string | null;
  mobile_phone?: string | null;
  department?: string | null;
  role: string;
  job_title?: string | null;
  date_joined?: string | null;
  is_active: boolean;
  is_blacklisted?: boolean;
  blacklist_reason?: string | null;
}

export interface ExitCaseActor {
  id: string;
  name: string;
  role?: string | null;
}

export interface ExitCase {
  id: string;
  user_id: string;
  user: ExitCaseUser | null;
  initiated_by?: string | null;
  initiator?: ExitCaseActor | null;
  initiation_source: "staff_resignation" | "hr_initiated";
  exit_category: ExitCategory;
  exit_type: string;
  notice_type: ExitNoticeType | null;
  submitted_at?: string | null;
  exit_date: string;
  status: "in_progress" | "completed" | "cancelled";
  personal_email_snapshot?: string | null;
  contact_address?: string | null;
  phone_numbers?: string | null;
  reasons_for_leaving: string[];
  other_reason_details?: string | null;
  resignation_note?: string | null;
  inventory_clearance_batch_id?: string | null;
  blacklisted_for_no_notice: boolean;
  interview_status: "pending" | "submitted" | "reviewed";
  interview_answers?: ExitInterviewAnswers | null;
  employee_comments?: string | null;
  employee_signed_at?: string | null;
  interviewer?: ExitCaseActor | null;
  interviewer_comments?: string | null;
  interviewer_signed_at?: string | null;
  department_status: ExitClearanceStatus;
  department_tasks_handed_over?: boolean | null;
  department_notes?: string | null;
  department_clearer?: ExitCaseActor | null;
  department_cleared_job_title?: string | null;
  department_cleared_at?: string | null;
  finance_status: ExitClearanceStatus;
  finance_has_obligations?: boolean | null;
  finance_obligations: FinanceObligationItem[];
  finance_notes?: string | null;
  finance_clearer?: ExitCaseActor | null;
  finance_cleared_job_title?: string | null;
  finance_cleared_at?: string | null;
  ict_status: ExitClearanceStatus;
  ict_assets_checklist: IctChecklistItem[];
  ict_equipment_comments?: string | null;
  ict_clearer?: ExitCaseActor | null;
  ict_cleared_job_title?: string | null;
  ict_cleared_at?: string | null;
  hr_status: ExitClearanceStatus;
  hr_assets_checklist: HrChecklistItem[];
  hr_final_comment?: string | null;
  hr_clearer?: ExitCaseActor | null;
  hr_cleared_post?: string | null;
  hr_cleared_at?: string | null;
  completed_at?: string | null;
  clearance_emailed_at?: string | null;
  clearance_emailed_to?: string | null;
  permissions?: {
    can_clear_department: boolean;
    can_clear_ict: boolean;
    can_clear_finance: boolean;
    can_clear_hr: boolean;
    can_review_interview: boolean;
  };
  assigned_gadgets?: AssignedGadgetSummary[];
  auto_finance_obligations?: FinanceObligationItem[];
  created_at?: string | null;
  updated_at?: string | null;
}

export async function getMyExitCase(): Promise<ExitCase | null> {
  const res = await api.get<{ data: ExitCase | null }>("/api/exit-cases/my");
  if (!res.success) return null;
  return res.data.data ?? null;
}

export async function submitResignation(payload: {
  notice_type: "2_weeks" | "1_month" | "immediate_no_pay";
  personal_email?: string | null;
  contact_address?: string | null;
  phone_numbers?: string | null;
  reasons_for_leaving?: string[];
  other_reason_details?: string | null;
  resignation_note?: string | null;
  interview_answers?: ExitInterviewAnswers | null;
  employee_comments?: string | null;
}) {
  const res = await api.post<{ message: string; data: ExitCase }>("/api/exit-cases/resign", payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to submit resignation" };
  }
  revalidatePath("/my/profile");
  revalidatePath("/hr/offboarding");
  return { data: res.data.data, message: res.data.message };
}

export async function submitExitInterview(
  id: string,
  payload: {
    reasons_for_leaving?: string[];
    other_reason_details?: string | null;
    personal_email?: string | null;
    contact_address?: string | null;
    phone_numbers?: string | null;
    answers: ExitInterviewAnswers;
    employee_comments?: string | null;
  }
) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/interview`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to submit exit interview" };
  }
  revalidatePath("/my/profile");
  revalidatePath(`/hr/offboarding/${id}`);
  return { data: res.data.data, message: res.data.message };
}

export async function getExitCases(status?: string): Promise<ExitCase[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await api.get<{ data: ExitCase[] }>(`/api/exit-cases${query}`);
  if (!res.success) return [];
  return res.data.data ?? [];
}

export async function getExitCase(id: string): Promise<ExitCase | null> {
  const res = await api.get<{ data: ExitCase }>(`/api/exit-cases/${id}`);
  if (!res.success) return null;
  return res.data.data ?? null;
}

export async function initiateHrExitCase(payload: {
  user_id: string;
  exit_category: ExitCategory;
  exit_type: "resignation" | "laid_off" | "termination" | "contract_ended" | "other";
  notice_type?: ExitNoticeType;
  exit_date: string;
  personal_email?: string | null;
  contact_address?: string | null;
  phone_numbers?: string | null;
  reasons_for_leaving?: string[];
  other_reason_details?: string | null;
  resignation_note?: string | null;
}) {
  const res = await api.post<{ message: string; data: ExitCase }>("/api/exit-cases", payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to initiate exit case" };
  }
  revalidatePath("/hr/offboarding");
  return { data: res.data.data, message: res.data.message };
}

export async function reviewExitInterview(id: string, interviewer_comments: string) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/interview/review`, {
    interviewer_comments,
  });
  if (!res.success) {
    return { error: res.error?.error || "Failed to save interview review" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  return { data: res.data.data, message: res.data.message };
}

export async function clearDepartmentStage(
  id: string,
  payload: { decision: "cleared" | "declined"; tasks_handed_over: boolean; notes?: string | null }
) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/clear/department`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to update department clearance" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  revalidatePath("/hr/offboarding");
  revalidatePath("/performance/probation");
  revalidatePath("/my/profile");
  return { data: res.data.data, message: res.data.message };
}

export async function clearIctStage(
  id: string,
  payload: { decision: "cleared" | "declined"; assets_checklist: IctChecklistItem[]; equipment_comments?: string | null }
) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/clear/ict`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to update ICT clearance" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  revalidatePath("/hr/offboarding");
  revalidatePath("/performance/probation");
  revalidatePath("/my/profile");
  return { data: res.data.data, message: res.data.message };
}

export async function clearFinanceStage(
  id: string,
  payload: {
    decision: "cleared" | "declined";
    has_obligations: boolean;
    obligations: FinanceObligationItem[];
    notes?: string | null;
  }
) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/clear/finance`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to update Finance clearance" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  revalidatePath("/hr/offboarding");
  revalidatePath("/performance/probation");
  revalidatePath("/my/profile");
  return { data: res.data.data, message: res.data.message };
}

export async function clearHrStage(
  id: string,
  payload: {
    decision: "cleared" | "declined";
    assets_checklist: HrChecklistItem[];
    final_comment?: string | null;
    override_pending?: boolean;
    deactivate_user?: boolean;
  }
) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/clear/hr`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to update HR final clearance" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  revalidatePath("/hr/offboarding");
  revalidatePath("/performance/probation");
  revalidatePath("/my/profile");
  return { data: res.data.data, message: res.data.message };
}

export async function resendClearanceEmail(id: string) {
  const res = await api.post<{ message: string; data: ExitCase }>(`/api/exit-cases/${id}/resend-clearance-email`, {});
  if (!res.success) {
    return { error: res.error?.error || "Failed to send clearance email" };
  }
  revalidatePath(`/hr/offboarding/${id}`);
  return { data: res.data.data, message: res.data.message };
}

export async function inspectExitGadget(
  assignmentId: number,
  exitCaseId: string,
  payload: {
    decision: "approved" | "rejected";
    return_condition_rating: "Excellent" | "Good" | "Fair" | "Poor" | "Broken" | "Lost";
    return_condition_details?: string | null;
    damage_assessment_fee?: number;
    notes?: string | null;
    return_checklist: {
      screen: string;
      charger: string;
      buttons: string;
      battery: string;
      ports: string;
      cameraMic: string;
      overall: string;
    };
  }
) {
  const res = await api.patch<{ message: string }>(`/api/admin/inventory/clearance/${assignmentId}/inspect`, payload);
  if (!res.success) {
    return { error: res.error?.error || "Failed to save gadget inspection" };
  }
  revalidatePath(`/hr/offboarding/${exitCaseId}`);
  revalidatePath("/hr/offboarding");
  return { message: res.data.message };
}
