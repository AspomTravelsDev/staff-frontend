import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(new URL("./performance-appraisal-pdf.tsx", import.meta.url), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
).outputText;

function loadPdfHelpers() {
  const loaded = { exports: {} };
  vm.runInNewContext(source, {
    module: loaded,
    exports: loaded.exports,
    require(name) {
      if (name === "react/jsx-runtime") {
        return { jsx: () => null, jsxs: () => null, Fragment: Symbol("Fragment") };
      }
      if (name === "@react-pdf/renderer") {
        return {
          Document: () => null,
          Image: () => null,
          Page: () => null,
          Text: () => null,
          View: () => null,
          StyleSheet: { create: (styles) => styles },
          pdf: () => ({ toBlob: async () => new Blob() }),
        };
      }
      if (name === "@/lib/performance-review") {
        return { formatPerformancePeriodLabel: (type, month) => `${type}:${month}` };
      }
      if (name === "@/lib/performance-self-assessment") {
        return { appraisalRatingScale: [], formatAppraisalTime: (value) => value };
      }
      throw new Error(`Unexpected import ${name}`);
    },
  });
  return loaded.exports;
}

const makeAssessment = (overrides) => ({
  id: overrides.id ?? overrides.stage,
  stage: overrides.stage,
  status: overrides.status ?? "submitted",
  assessor_name: overrides.assessor_name ?? `${overrides.stage} reviewer`,
  version: 1,
  comment: overrides.comment ?? `${overrides.stage} comment`,
  section_comments: overrides.section_comments ?? {},
  submitted_at: overrides.submitted_at ?? "2026-12-09T14:54:00Z",
  updated_at: "2026-12-09T14:54:00Z",
  answers: overrides.answers ?? [{ criterion_id: "c1", rating: 4, comment: null, evidence: null }],
});

test("normalizeAppraisalForPdf excludes draft assessments and preserves supervisor and in-progress metadata", () => {
  const { normalizeAppraisalForPdf } = loadPdfHelpers();

  const normalized = normalizeAppraisalForPdf({
    id: "app-1",
    employee_name: "Ehiorobo Maryjane",
    employee_staff_id: "ASP0307",
    department: "Visa",
    is_supervisor: true,
    type: "monthly_kpi",
    month: "2026-11",
    submission_deadline: "2026-12-05",
    reviewer_route: "compliance",
    reviewer_name: null,
    hr_reviewer_name: "Oyelola Adebimpe",
    compliance_reviewer_name: "Compliance Lead",
    mp_reviewer_name: "Nancy O Peters",
    final_score: null,
    total_score: null,
    total_max_score: null,
    completed_at: null,
    criteria: [{ id: "c1", name: "KPI 1", description: "", expectation: "Target", applies_to: "all_staff" }],
    preceding_assessments: [
      makeAssessment({ stage: "self", comment: "My self reflection." }),
      makeAssessment({ stage: "hr", comment: "HR review comment." }),
      makeAssessment({ stage: "compliance", comment: "Compliance review comment." }),
    ],
    assessment: makeAssessment({ stage: "mp", status: "draft", comment: "Private MP draft." }),
  });

  assert.equal(normalized.is_supervisor, true);
  assert.equal(normalized.completed_at, null);
  assert.deepEqual(
    Array.from(normalized.assessments, (item) => item.stage),
    ["self", "hr", "compliance"],
  );
});

test("getReviewerFeedbackAssessments excludes staff self-assessment and orders all submitted reviewer comments", () => {
  const { normalizeAppraisalForPdf, getReviewerFeedbackAssessments } = loadPdfHelpers();

  const normalized = normalizeAppraisalForPdf({
    id: "app-2",
    employee_name: "Rufai Al-ihssanah Adedotun",
    employee_staff_id: "ASP0175",
    department: "Ticketing",
    is_supervisor: false,
    type: "monthly_kpi",
    month: "2026-11",
    reviewer_route: "supervisor",
    reviewer_name: "Ogunseye Odunayo",
    hr_reviewer_name: "Oyelola Adebimpe",
    compliance_reviewer_name: "Compliance Lead",
    mp_reviewer_name: "Nancy O Peters",
    final_score: "3.85",
    total_score: null,
    total_max_score: null,
    completed_at: "2026-12-10T10:00:00Z",
    criteria: [{ id: "c1", name: "KPI 1", description: "", expectation: "Target", applies_to: "all_staff" }],
    assessments: [
      makeAssessment({ stage: "mp", comment: "MP final comment." }),
      makeAssessment({ stage: "self", comment: "Self assessment should not appear." }),
      makeAssessment({ stage: "compliance", comment: "Compliance comment." }),
      makeAssessment({ stage: "hr", comment: "HR comment." }),
      makeAssessment({ stage: "supervisor", comment: "Supervisor comment." }),
    ],
  });

  const feedback = getReviewerFeedbackAssessments(
    normalized.assessments,
    normalized.type,
  );
  assert.deepEqual(
    Array.from(feedback, (item) => item.stage),
    ["supervisor", "hr", "compliance", "mp"],
  );
});

test("getReviewerFeedbackAssessments keeps staff self-assessment on bi-yearly appraisals", () => {
  const { normalizeAppraisalForPdf, getReviewerFeedbackAssessments } = loadPdfHelpers();

  const normalized = normalizeAppraisalForPdf({
    id: "app-3",
    employee_name: "Ada Obi",
    employee_staff_id: "ASP0412",
    department: "Visa",
    is_supervisor: false,
    type: "appraisal",
    month: "2026-12",
    reviewer_route: "supervisor",
    reviewer_name: "Supervisor Name",
    hr_reviewer_name: null,
    compliance_reviewer_name: null,
    mp_reviewer_name: "Nancy O Peters",
    final_score: "4.20",
    total_score: 21,
    total_max_score: 25,
    completed_at: "2026-12-20T10:00:00Z",
    criteria: [{ id: "c1", name: "Indicator 1", description: "", expectation: "Target", applies_to: "all_staff" }],
    assessments: [
      makeAssessment({
        stage: "mp",
        comment: null,
        section_comments: { management_comment: "Solid year." },
      }),
      makeAssessment({
        stage: "self",
        comment: null,
        section_comments: {
          job_achievements: "Cleared backlog.",
          initiatives_achieved: "Automated intake.",
        },
      }),
      makeAssessment({
        stage: "supervisor",
        comment: null,
        section_comments: {
          improvement_areas: "Time management.",
          recommendation: "Lead mentorship.",
          justification: "Consistent output.",
        },
      }),
    ],
  });

  const feedback = getReviewerFeedbackAssessments(
    normalized.assessments,
    normalized.type,
  );
  assert.deepEqual(
    Array.from(feedback, (item) => item.stage),
    ["self", "supervisor", "mp"],
  );
});
