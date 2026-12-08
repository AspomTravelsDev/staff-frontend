export interface InterviewTestMcqQuestion {
  id: string;
  question: string;
  options: string[];
  correct_option_index: number;
  points: number;
}

export interface InterviewTestWrittenQuestion {
  id: string;
  question: string;
  guide?: string | null;
  max_points: number;
}

export interface InterviewTestTemplate {
  id: string;
  department: string;
  title: string;
  instructions: string | null;
  comprehension_title: string | null;
  comprehension_passage: string;
  reading_duration_seconds: number;
  test_duration_seconds: number;
  pass_mark: number;
  mcq_questions: InterviewTestMcqQuestion[];
  written_questions: InterviewTestWrittenQuestion[];
  updated_by?: string | null;
  updater?: { id: string; name: string } | null;
  created_at: string;
  updated_at: string;
}

export type InterviewTestSessionStatus =
  | "invited"
  | "reading"
  | "in_progress"
  | "submitted"
  | "graded"
  | "expired";

export interface InterviewTestSession {
  id: string;
  token: string;
  template_id: string | null;
  candidate_id: string | null;
  recruitment_role_id: string | null;
  department: string;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string | null;
  template_snapshot: {
    title: string;
    instructions: string | null;
    comprehension_title: string | null;
    comprehension_passage: string;
    reading_duration_seconds: number;
    test_duration_seconds: number;
    pass_mark: number;
    mcq_questions: InterviewTestMcqQuestion[];
    written_questions: InterviewTestWrittenQuestion[];
  };
  status: InterviewTestSessionStatus;
  invited_at: string | null;
  reading_started_at: string | null;
  reading_completed_at: string | null;
  test_started_at: string | null;
  submitted_at: string | null;
  graded_at: string | null;
  expires_at: string | null;
  mcq_answers: Record<string, number> | null;
  written_answers: Record<string, string> | null;
  written_grades: Record<string, { score: number; feedback?: string | null }> | null;
  mcq_score: number | null;
  mcq_max_score: number | null;
  written_score: number | null;
  written_max_score: number | null;
  total_score_100: number | null;
  passed: boolean | null;
  grader_notes: string | null;
  graded_by: string | null;
  candidate?: { id: string; name: string; recruitment_role_id: string } | null;
  role?: { id: string; title: string; department: string } | null;
  grader?: { id: string; name: string } | null;
  created_at: string;
  updated_at: string;
}

export interface PublicInterviewTestState {
  id: string;
  status: InterviewTestSessionStatus;
  department: string;
  applicant_name: string;
  title: string;
  instructions: string | null;
  reading_duration_seconds: number;
  test_duration_seconds: number;
  reading_remaining_seconds: number | null;
  test_remaining_seconds: number | null;
  expires_at: string | null;
  submitted_at: string | null;
  comprehension_title: string | null;
  comprehension_passage: string | null;
  mcq_questions: Array<{
    id: string;
    question: string;
    options: string[];
    points: number;
  }>;
  written_questions: Array<{
    id: string;
    question: string;
    max_points: number;
  }>;
  mcq_answers: Record<string, number>;
  written_answers: Record<string, string>;
  mcq_count: number;
  written_count: number;
}
