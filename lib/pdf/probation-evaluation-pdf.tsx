import {
  Document,
  Image,
  Page,
  Path,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { format } from "date-fns";
import type { ProbationEvaluation } from "@/lib/api/probation";

const CheckMark = ({ size = 10, color = "#0f172a" }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M20 6L9 17L4 12"
      stroke={color}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </Svg>
);

const CheckBox = ({ checked }: { checked: boolean }) => (
  <View
    style={{
      width: 12,
      height: 12,
      borderWidth: 1,
      borderColor: "#0f172a",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 5,
      backgroundColor: "#ffffff",
    }}
  >
    {checked ? <CheckMark size={9} /> : null}
  </View>
);

function formatPdfDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMMM yyyy");
}

function formatPdfDateTime(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy, h:mm a");
}

const DECISION_LABELS: Record<string, string> = {
  pass: "Passed / Approved",
  extend: "Extended Probation Period",
  fail: "Failed / Discontinuation",
  cancel: "Cancelled",
};

const styles = StyleSheet.create({
  page: {
    padding: "11mm 13mm 15mm 13mm",
    fontFamily: "Helvetica",
    fontSize: 8.5,
    lineHeight: 1.35,
    color: "#0f172a",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 10,
  },
  logo: {
    width: 92,
    height: 34,
    objectFit: "contain",
  },
  title: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  sectionBanner: {
    backgroundColor: "#e2e8f0",
    paddingVertical: 4,
    paddingHorizontal: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 9.5,
    textAlign: "center",
  },
  sectionBannerBottomBorder: {
    borderBottomWidth: 0.8,
    borderBottomColor: "#334155",
  },
  table: {
    borderWidth: 1,
    borderColor: "#334155",
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    borderTopWidth: 0.8,
    borderTopColor: "#334155",
  },
  rowNoTop: {
    flexDirection: "row",
  },
  cell: {
    paddingVertical: 4,
    paddingHorizontal: 5,
    borderRightWidth: 0.8,
    borderRightColor: "#334155",
  },
  cellLast: {
    paddingVertical: 4,
    paddingHorizontal: 5,
  },
  labelCell: {
    backgroundColor: "#f8fafc",
    fontFamily: "Helvetica-Bold",
  },
  bold: {
    fontFamily: "Helvetica-Bold",
  },
  muted: {
    color: "#475569",
    fontSize: 7.5,
  },
  criteriaBox: {
    borderWidth: 1,
    borderColor: "#334155",
    marginBottom: 8,
  },
  criteriaBody: {
    flexDirection: "row",
    padding: 6,
  },
  criteriaList: {
    flex: 4,
    fontSize: 7.8,
    lineHeight: 1.4,
  },
  criteriaNote: {
    flex: 1,
    borderLeftWidth: 0.8,
    borderLeftColor: "#334155",
    paddingLeft: 6,
    justifyContent: "center",
    fontFamily: "Helvetica-BoldOblique",
    fontSize: 8,
  },
  ratingHeaderGroup: {
    flexDirection: "column",
    flex: 5,
  },
  ratingCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRightWidth: 0.8,
    borderRightColor: "#334155",
  },
  ratingCellLast: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 3,
    paddingHorizontal: 2,
  },
  scaleBox: {
    borderWidth: 1,
    borderColor: "#334155",
    flexDirection: "row",
    marginBottom: 8,
  },
  boxArea: {
    borderWidth: 1,
    borderColor: "#334155",
    marginBottom: 10,
  },
  boxBody: {
    padding: 7,
    minHeight: 72,
    fontSize: 8.5,
    lineHeight: 1.45,
  },
  twoColBody: {
    flexDirection: "row",
    borderTopWidth: 0.8,
    borderTopColor: "#334155",
    minHeight: 145,
  },
  twoColLeft: {
    flex: 1,
    padding: 7,
    borderRightWidth: 0.8,
    borderRightColor: "#334155",
    fontSize: 8.5,
    lineHeight: 1.45,
  },
  twoColRight: {
    flex: 1,
    padding: 7,
    fontSize: 8.5,
    lineHeight: 1.45,
  },
  footer: {
    position: "absolute",
    bottom: 18,
    right: 36,
    fontSize: 8,
    color: "#475569",
  },
});

const PageHeader = ({ logoUrl }: { logoUrl: string }) => (
  <View style={styles.headerRow}>
    {/* eslint-disable-next-line jsx-a11y/alt-text */}
    {logoUrl ? <Image src={logoUrl} style={styles.logo} /> : null}
    <Text style={styles.title}>Probationary Performance Evaluation</Text>
  </View>
);

interface ProbationEvaluationPdfDocumentProps {
  evaluation: ProbationEvaluation;
  logoUrl?: string;
}

export function ProbationEvaluationPdfDocument({
  evaluation,
  logoUrl = "/aspom-logo.png",
}: ProbationEvaluationPdfDocumentProps) {
  const emp = evaluation.employee;
  const record = evaluation.probation_record;
  const ratings = evaluation.ratings || {};

  const score =
    evaluation.total_score !== null && evaluation.total_score !== undefined
      ? evaluation.total_score
      : evaluation.criteria_definitions.reduce(
          (sum, c) => sum + (Number(ratings[c.key]) || 0),
          0,
        );

  const scaleBands = [
    { key: "unsatisfactory", range: "< 20", label: "Unsatisfactory" },
    { key: "requires_improvement", range: "20–29", label: "Requires Improvement" },
    { key: "met_expectations", range: "30–39", label: "Met Expectations" },
    { key: "exceeded_expectations", range: "40–44", label: "Exceeded Expectations" },
    { key: "exceptional", range: "45–50", label: "Exceptional" },
  ];

  const activeBand =
    evaluation.performance_band ||
    (score < 20
      ? "unsatisfactory"
      : score <= 29
        ? "requires_improvement"
        : score <= 39
          ? "met_expectations"
          : score <= 44
            ? "exceeded_expectations"
            : "exceptional");

  return (
    <Document
      title={`Probationary Performance Evaluation - ${emp?.name || "Employee"}`}
      author="ASPOM Travels Staff Portal"
    >
      {/* PAGE 1 OF 3 */}
      <Page size="A4" style={styles.page}>
        <PageHeader logoUrl={logoUrl} />

        {/* Employee Information */}
        <View style={styles.table}>
          <View style={styles.sectionBanner}>
            <Text>Employee Information</Text>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>Name</Text>
            </View>
            <View style={[styles.cell, { width: "36%" }]}>
              <Text style={styles.bold}>{(emp?.name || "—").toUpperCase()}</Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>ID #</Text>
            </View>
            <View style={[styles.cellLast, { width: "32%" }]}>
              <Text>{emp?.staff_id || "—"}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>Designation</Text>
            </View>
            <View style={[styles.cell, { width: "36%" }]}>
              <Text>{(emp?.designation || "—").toUpperCase()}</Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>Department</Text>
            </View>
            <View style={[styles.cellLast, { width: "32%" }]}>
              <Text>{(emp?.department || "—").toUpperCase()}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>Date of Joining</Text>
            </View>
            <View style={[styles.cell, { width: "36%" }]}>
              <Text>{formatPdfDate(emp?.date_joined)}</Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>Review / Due Date</Text>
            </View>
            <View style={[styles.cellLast, { width: "26%" }]}>
              <Text>{formatPdfDate(record?.end_date)}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "16%" }]}>
              <Text>Assessor</Text>
            </View>
            <View style={[styles.cell, { width: "36%" }]}>
              <Text>
                {(
                  evaluation.supervisor_signed_name ||
                  evaluation.supervisor?.name ||
                  "—"
                ).toUpperCase()}
              </Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>Assessor&apos;s Designation</Text>
            </View>
            <View style={[styles.cellLast, { width: "26%" }]}>
              <Text>
                {(
                  evaluation.supervisor_signed_designation ||
                  evaluation.supervisor?.designation ||
                  "—"
                ).toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {/* Scoring Criteria */}
        <View style={styles.criteriaBox}>
          <View style={[styles.sectionBanner, styles.sectionBannerBottomBorder]}>
            <Text>Performance Rating / Scoring Criteria</Text>
          </View>
          <View style={styles.criteriaBody}>
            <View style={styles.criteriaList}>
              <Text>5 = Exceptional (Constantly exceeds position requirements – i.e. more than 90%)</Text>
              <Text>4 = Exceeded Expectations (Constantly meets and occasionally exceeds requirements – 81–90%)</Text>
              <Text>3 = Met Expectations (Mostly meets the position requirements – i.e. 70–80% achievement)</Text>
              <Text>2 = Requires Improvement (Occasionally doesn&apos;t meet minimum requirement – i.e. 50–69%)</Text>
              <Text>1 = Unsatisfactory (Does not meet minimum position requirement – i.e. &lt; 50% achievement)</Text>
            </View>
            <View style={styles.criteriaNote}>
              <Text>* Fraction is not acceptable</Text>
            </View>
          </View>
        </View>

        {/* 10 Areas of Evaluation */}
        <View style={styles.table}>
          <View style={[styles.rowNoTop, { backgroundColor: "#e2e8f0" }]}>
            <View style={[styles.cell, { width: "6%", justifyContent: "center", alignItems: "center" }]}>
              <Text style={styles.bold}>SL#</Text>
            </View>
            <View style={[styles.cell, { width: "49%", justifyContent: "center", alignItems: "center" }]}>
              <Text style={styles.bold}>Areas of Evaluation</Text>
            </View>
            <View style={styles.ratingHeaderGroup}>
              <View style={{ borderBottomWidth: 0.8, borderBottomColor: "#334155", paddingVertical: 2, alignItems: "center" }}>
                <Text style={styles.bold}>Ratings</Text>
              </View>
              <View style={styles.rowNoTop}>
                {[
                  { n: "1", l: "Unsatisfactory" },
                  { n: "2", l: "Requires\nImprovement" },
                  { n: "3", l: "Met\nExpectations" },
                  { n: "4", l: "Exceeded\nExpectations" },
                  { n: "5", l: "Exceptional" },
                ].map((col, idx) => (
                  <View
                    key={col.n}
                    style={idx === 4 ? styles.ratingCellLast : styles.ratingCell}
                  >
                    <Text style={styles.bold}>{col.n}</Text>
                    <Text style={{ fontSize: 6.2, textAlign: "center", marginTop: 1 }}>{col.l}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {evaluation.criteria_definitions.map((criterion) => {
            const val = Number(ratings[criterion.key]) || 0;
            return (
              <View key={criterion.key} style={styles.row}>
                <View style={[styles.cell, { width: "6%", alignItems: "center", justifyContent: "center" }]}>
                  <Text>{criterion.number}</Text>
                </View>
                <View style={[styles.cell, { width: "49%", justifyContent: "center" }]}>
                  <Text>
                    <Text style={styles.bold}>{criterion.label}</Text>
                    {criterion.description ? ` (${criterion.description})` : ""}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", flex: 5 }}>
                  {[1, 2, 3, 4, 5].map((num, idx) => {
                    const baseCellStyle = idx === 4 ? styles.ratingCellLast : styles.ratingCell;
                    return (
                      <View
                        key={num}
                        style={
                          val === num
                            ? [baseCellStyle, { backgroundColor: "#eff6ff" }]
                            : baseCellStyle
                        }
                      >
                        <Text style={val === num ? styles.bold : undefined}>
                          {val === num ? String(num) : ""}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>

        {/* Overall Performance Scale */}
        <View style={styles.scaleBox}>
          <View style={[styles.cell, styles.labelCell, { width: "26%", justifyContent: "center" }]}>
            <Text>Overall Performance Scale (based on total score)</Text>
          </View>
          {scaleBands.map((band, idx) => {
            const isSelected = activeBand === band.key && score > 0;
            const baseBandStyle = idx === scaleBands.length - 1 ? styles.cellLast : styles.cell;
            const bandCenterStyle = { flex: 1, alignItems: "center" as const, justifyContent: "center" as const };
            return (
              <View
                key={band.key}
                style={
                  isSelected
                    ? [baseBandStyle, bandCenterStyle, { backgroundColor: "#dbeafe" }]
                    : [baseBandStyle, bandCenterStyle]
                }
              >
                <Text style={styles.bold}>{band.range}</Text>
                <Text style={{ fontSize: 7, textAlign: "center" }}>{band.label}</Text>
              </View>
            );
          })}
        </View>

        {/* Total Score & Assessor Sign-off */}
        <View style={styles.table}>
          <View style={styles.rowNoTop}>
            <View style={[styles.cell, styles.labelCell, { width: "68%", alignItems: "center" }]}>
              <Text>Total Score</Text>
            </View>
            <View style={[styles.cellLast, { width: "32%", alignItems: "center" }]}>
              <Text style={styles.bold}>{score} / 50</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "68%", alignItems: "center" }]}>
              <Text>Sign-off of Assessor / Supervisor</Text>
            </View>
            <View style={[styles.cellLast, { width: "32%", alignItems: "center" }]}>
              <Text>
                {evaluation.supervisor_signed_name
                  ? `${evaluation.supervisor_signed_name}`
                  : "Pending submission"}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.footer}>Page 1 of 3</Text>
      </Page>

      {/* PAGE 2 OF 3 */}
      <Page size="A4" style={styles.page}>
        <PageHeader logoUrl={logoUrl} />

        {/* Recommendation by Assessor / Supervisor */}
        <View style={styles.boxArea}>
          <View style={styles.sectionBanner}>
            <Text>Recommendation by Assessor / Supervisor</Text>
          </View>
          <View style={[styles.row, { backgroundColor: "#f1f5f9" }]}>
            <View style={[styles.cell, { flex: 1, alignItems: "center" }]}>
              <Text style={styles.bold}>Improvement Areas</Text>
            </View>
            <View style={[styles.cellLast, { flex: 1, alignItems: "center" }]}>
              <Text style={styles.bold}>Suggestion / Recommendation</Text>
            </View>
          </View>
          <View style={styles.twoColBody}>
            <View style={styles.twoColLeft}>
              <Text>{evaluation.supervisor_improvement_areas || "None recorded."}</Text>
            </View>
            <View style={styles.twoColRight}>
              <Text>{evaluation.supervisor_recommendation_notes || "None recorded."}</Text>
            </View>
          </View>
        </View>

        {/* Discussion confirmation */}
        <View style={{ marginBottom: 10 }}>
          <Text style={[styles.bold, { marginBottom: 6 }]}>
            Has the assessment been communicated to the employee by the assessor / supervisor through a discussion?
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <CheckBox checked={evaluation.discussed_with_employee === true} />
              <Text style={styles.bold}>Yes</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <CheckBox checked={evaluation.discussed_with_employee === false} />
              <Text style={styles.bold}>No</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
              <Text style={{ marginRight: 8 }}>If Yes; Date of Discussion:</Text>
              <View style={{ borderWidth: 0.8, borderColor: "#64748b", paddingVertical: 3, paddingHorizontal: 8, minWidth: 120 }}>
                <Text>
                  {evaluation.discussed_with_employee
                    ? formatPdfDate(evaluation.discussion_date)
                    : "N/A"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Comments by Assessor / Supervisor */}
        <View style={styles.boxArea}>
          <View style={[styles.sectionBanner, styles.sectionBannerBottomBorder]}>
            <Text>Comments and Sign-off by Assessor / Supervisor</Text>
          </View>
          <View style={styles.boxBody}>
            <Text>{evaluation.supervisor_comments || "No additional comments recorded."}</Text>
          </View>
        </View>

        {/* Recommendation by Human Resource Department */}
        <View style={styles.boxArea}>
          <View style={styles.sectionBanner}>
            <Text>Recommendation by Human Resource Department</Text>
          </View>
          <View style={[styles.row, { backgroundColor: "#f1f5f9" }]}>
            <View style={[styles.cell, { flex: 1, alignItems: "center" }]}>
              <Text style={styles.bold}>Improvement Areas</Text>
            </View>
            <View style={[styles.cellLast, { flex: 1, alignItems: "center" }]}>
              <Text style={styles.bold}>Suggestion / Recommendation</Text>
            </View>
          </View>
          <View style={styles.twoColBody}>
            <View style={styles.twoColLeft}>
              <Text>{evaluation.hr_improvement_areas || "Pending HR review."}</Text>
            </View>
            <View style={styles.twoColRight}>
              <Text>{evaluation.hr_recommendation_notes || "Pending HR review."}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.footer}>Page 2 of 3</Text>
      </Page>

      {/* PAGE 3 OF 3 */}
      <Page size="A4" style={styles.page}>
        <PageHeader logoUrl={logoUrl} />

        {/* Confidential Final Recommendation */}
        <View style={styles.table}>
          <View style={styles.sectionBanner}>
            <Text>
              Final Recommendation (by Human Resource Department): (Not to be shown to appraisee)
            </Text>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { flex: 1, flexDirection: "row", alignItems: "center" }]}>
              <CheckBox checked={evaluation.final_recommendation === "confirm_without_increment"} />
              <Text>Confirmation Without Increment</Text>
            </View>
            <View style={[styles.cellLast, { flex: 1, flexDirection: "row", alignItems: "center" }]}>
              <CheckBox checked={evaluation.final_recommendation === "confirm_with_increment"} />
              <Text>Confirmation With Increment</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, { flex: 1, flexDirection: "row", alignItems: "center" }]}>
              <CheckBox checked={evaluation.final_recommendation === "extend_probation"} />
              <Text>
                Extending Probationary Period
                {evaluation.extension_duration ? ` for ${evaluation.extension_duration}` : ""}
              </Text>
            </View>
            <View style={[styles.cellLast, { flex: 1, flexDirection: "row", alignItems: "center" }]}>
              <CheckBox checked={evaluation.final_recommendation === "discontinue_employment"} />
              <Text>Discontinuation of Employment</Text>
            </View>
          </View>
        </View>

        {/* Justification */}
        <View style={styles.boxArea}>
          <View style={[styles.sectionBanner, styles.sectionBannerBottomBorder]}>
            <Text>Justification by Human Resource Department for Final Recommendation</Text>
          </View>
          <View style={[styles.boxBody, { minHeight: 110 }]}>
            <Text>{evaluation.final_recommendation_justification || "Pending justification."}</Text>
          </View>
        </View>

        {/* Assessor Sign-off */}
        <View style={styles.table}>
          <View style={styles.rowNoTop}>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>Assessor / Supervisor</Text>
            </View>
            <View style={[styles.cell, { width: "33%" }]}>
              <Text>{evaluation.supervisor_signed_name || "Pending"}</Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "15%" }]}>
              <Text>Designation</Text>
            </View>
            <View style={[styles.cellLast, { width: "30%" }]}>
              <Text>{evaluation.supervisor_signed_designation || "—"}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>Submitted At</Text>
            </View>
            <View style={[styles.cellLast, { width: "78%" }]}>
              <Text>{formatPdfDateTime(evaluation.supervisor_submitted_at)}</Text>
            </View>
          </View>
        </View>

        {/* HR Review & Sign-off */}
        <View style={styles.boxArea}>
          <View style={[styles.sectionBanner, styles.sectionBannerBottomBorder]}>
            <Text>Comments &amp; Final Decision by Head of Human Resources Department</Text>
          </View>
          <View style={[styles.boxBody, { minHeight: 95 }]}>
            <Text>{evaluation.hr_comments || "Pending HR review."}</Text>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>Final HR Decision</Text>
            </View>
            <View style={[styles.cell, { width: "33%" }]}>
              <Text style={styles.bold}>
                {evaluation.hr_decision
                  ? DECISION_LABELS[evaluation.hr_decision] || evaluation.hr_decision
                  : "Pending"}
              </Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "15%" }]}>
              <Text>HR Sign-off</Text>
            </View>
            <View style={[styles.cellLast, { width: "30%" }]}>
              <Text>{evaluation.hr_signed_name || "Pending"}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={[styles.cell, styles.labelCell, { width: "22%" }]}>
              <Text>HR Designation</Text>
            </View>
            <View style={[styles.cell, { width: "33%" }]}>
              <Text>{evaluation.hr_signed_designation || "—"}</Text>
            </View>
            <View style={[styles.cell, styles.labelCell, { width: "15%" }]}>
              <Text>Finalized At</Text>
            </View>
            <View style={[styles.cellLast, { width: "30%" }]}>
              <Text>{formatPdfDateTime(evaluation.hr_submitted_at)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.footer}>Page 3 of 3</Text>
      </Page>
    </Document>
  );
}
