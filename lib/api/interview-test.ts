"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/api/client";
import type {
  InterviewTestMcqQuestion,
  InterviewTestSession,
  InterviewTestTemplate,
  InterviewTestWrittenQuestion,
  PublicInterviewTestState,
} from "@/lib/types/interview-test";

export type ActionResult<T> =
  | { success: true; data: T; message?: string; email_sent?: boolean; email_error?: string | null }
  | { success: false; error: string };

export async function getInterviewTestTemplates(): Promise<InterviewTestTemplate[]> {
  const response = await api.get<{ data: InterviewTestTemplate[] }>(
    "/api/recruitment/interview-tests/templates"
  );
  if (!response.success) {
    throw new Error(response.error?.error || "Failed to load interview test templates");
  }
  return response.data.data;
}

export async function saveInterviewTestTemplate(payload: {
  department: string;
  title: string;
  instructions?: string | null;
  comprehension_title?: string | null;
  comprehension_passage: string;
  reading_duration_seconds: number;
  test_duration_seconds: number;
  pass_mark: number;
  mcq_questions: InterviewTestMcqQuestion[];
  written_questions: InterviewTestWrittenQuestion[];
}): Promise<ActionResult<InterviewTestTemplate>> {
  const response = await api.put<{ data: InterviewTestTemplate; message?: string }>(
    "/api/recruitment/interview-tests/templates",
    payload
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not save interview test template.",
    };
  }
  revalidatePath("/hr/interview-tests");
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
  };
}

export async function getInterviewTestSessions(params?: {
  department?: string;
  status?: string;
  candidate_id?: string;
}): Promise<InterviewTestSession[]> {
  const search = new URLSearchParams();
  if (params?.department) search.set("department", params.department);
  if (params?.status) search.set("status", params.status);
  if (params?.candidate_id) search.set("candidate_id", params.candidate_id);
  const query = search.toString();
  const response = await api.get<{ data: InterviewTestSession[] }>(
    `/api/recruitment/interview-tests/sessions${query ? `?${query}` : ""}`
  );
  if (!response.success) {
    throw new Error(response.error?.error || "Failed to load interview test sessions");
  }
  return response.data.data;
}

export async function createInterviewTestSession(payload: {
  department: string;
  candidate_id?: string;
  applicant_name?: string;
  applicant_email?: string;
  applicant_phone?: string;
}): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.post<{
    data: InterviewTestSession;
    message?: string;
    email_sent?: boolean;
    email_error?: string | null;
  }>("/api/recruitment/interview-tests/sessions", payload);
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not create interview test session.",
    };
  }
  revalidatePath("/hr/interview-tests");
  revalidatePath("/hr/recruitment");
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
    email_sent: response.data.email_sent,
    email_error: response.data.email_error,
  };
}

export async function getInterviewTestSession(id: string): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.get<{ data: InterviewTestSession }>(
    `/api/recruitment/interview-tests/sessions/${id}`
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Failed to load interview test session.",
    };
  }
  return { success: true, data: response.data.data };
}

export async function gradeInterviewTestSession(
  id: string,
  payload: {
    grades: Record<string, { score: number; feedback?: string }>;
    grader_notes?: string;
  }
): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.post<{ data: InterviewTestSession; message?: string }>(
    `/api/recruitment/interview-tests/sessions/${id}/grade`,
    payload
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Failed to save grades.",
    };
  }
  revalidatePath("/hr/interview-tests");
  revalidatePath("/hr/recruitment");
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
  };
}

export async function resendInterviewTestInvite(id: string): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.post<{ data: InterviewTestSession; message?: string; email_sent?: boolean }>(
    `/api/recruitment/interview-tests/sessions/${id}/resend`,
    {}
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not resend invitation email.",
    };
  }
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
    email_sent: response.data.email_sent,
  };
}

export async function revokeInterviewTestSession(id: string): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.post<{ data: InterviewTestSession; message?: string }>(
    `/api/recruitment/interview-tests/sessions/${id}/revoke`,
    {}
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not revoke interview test invitation.",
    };
  }
  revalidatePath("/hr/interview-tests");
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
  };
}

export async function promoteInterviewTestSession(
  id: string,
  recruitmentRoleId: string
): Promise<ActionResult<InterviewTestSession>> {
  const response = await api.post<{ data: InterviewTestSession; message?: string }>(
    `/api/recruitment/interview-tests/sessions/${id}/promote`,
    { recruitment_role_id: recruitmentRoleId }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not add applicant to recruitment role.",
    };
  }
  revalidatePath("/hr/interview-tests");
  revalidatePath("/hr/recruitment");
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
  };
}

// --- Public Applicant Actions ---

export async function fetchPublicInterviewTest(
  token: string
): Promise<ActionResult<PublicInterviewTestState>> {
  const response = await api.get<{ data: PublicInterviewTestState }>(
    `/api/public/interview-tests/${encodeURIComponent(token)}`,
    { skipAuth: true }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Interview test link not found.",
    };
  }
  return { success: true, data: response.data.data };
}

export async function startPublicReading(
  token: string
): Promise<ActionResult<PublicInterviewTestState>> {
  const response = await api.post<{ data: PublicInterviewTestState }>(
    `/api/public/interview-tests/${encodeURIComponent(token)}/start-reading`,
    {},
    { skipAuth: true }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not start reading phase.",
    };
  }
  return { success: true, data: response.data.data };
}

export async function startPublicQuestions(
  token: string
): Promise<ActionResult<PublicInterviewTestState>> {
  const response = await api.post<{ data: PublicInterviewTestState }>(
    `/api/public/interview-tests/${encodeURIComponent(token)}/start-questions`,
    {},
    { skipAuth: true }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not proceed to questions.",
    };
  }
  return { success: true, data: response.data.data };
}

export async function savePublicAnswers(
  token: string,
  payload: {
    mcq_answers: Record<string, number>;
    written_answers: Record<string, string>;
  }
): Promise<ActionResult<PublicInterviewTestState>> {
  const response = await api.patch<{ data: PublicInterviewTestState }>(
    `/api/public/interview-tests/${encodeURIComponent(token)}/answers`,
    payload,
    { skipAuth: true }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not save answers.",
    };
  }
  return { success: true, data: response.data.data };
}

export async function submitPublicInterviewTest(
  token: string,
  payload: {
    mcq_answers: Record<string, number>;
    written_answers: Record<string, string>;
  }
): Promise<ActionResult<PublicInterviewTestState>> {
  const response = await api.post<{ data: PublicInterviewTestState; message?: string }>(
    `/api/public/interview-tests/${encodeURIComponent(token)}/submit`,
    payload,
    { skipAuth: true }
  );
  if (!response.success) {
    return {
      success: false,
      error: response.error?.error || "Could not submit interview test.",
    };
  }
  return {
    success: true,
    data: response.data.data,
    message: response.data.message,
  };
}
