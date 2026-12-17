"use client";

import { useState } from "react";
import {
  Document,
  Page,
  View,
  Text,
  StyleSheet,
  Image,
  Svg,
  Path,
  pdf,
} from "@react-pdf/renderer";
import { saveAs } from "file-saver";
import { format } from "date-fns";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExitCase } from "@/lib/api/exit-cases";

const COMPANY_LOGO_URL = "/aspom-logo.png";

const VOLUNTARY_OPTIONS = [
  "Another Position",
  "Personal Reasons",
  "Relocation",
  "Retirement",
  "Educational Pursuit",
  "Other",
];

const INVOLUNTARY_OPTIONS = [
  "Attendance",
  "Violation of Company Policy",
  "Termination",
  "Dismissal",
  "Reorganization",
  "Other",
];

const formatPdfDate = (dateStr?: string | null): string => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
    return Number.isNaN(d.getTime()) ? String(dateStr) : format(d, "dd MMM yyyy");
  } catch {
    return String(dateStr);
  }
};

const CheckboxBox = ({ checked }: { checked: boolean }) => (
  <View
    style={{
      width: 10,
      height: 10,
      borderWidth: 1,
      borderColor: checked ? "#1e3a8a" : "#94a3b8",
      backgroundColor: checked ? "#1e3a8a" : "#ffffff",
      borderRadius: 2,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 5,
    }}
  >
    {checked && (
      <Svg width={7} height={7} viewBox="0 0 24 24">
        <Path
          d="M20 6L9 17L4 12"
          stroke="#ffffff"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    )}
  </View>
);

const StatusTag = ({ status }: { status: string }) => {
  const s = (status || "pending").toLowerCase();
  const bg =
    s === "cleared" || s === "completed" || s === "reviewed"
      ? "#dcfce7"
      : s === "declined"
        ? "#fee2e2"
        : "#f1f5f9";
  const color =
    s === "cleared" || s === "completed" || s === "reviewed"
      ? "#166534"
      : s === "declined"
        ? "#991b1b"
        : "#475569";

  return (
    <View
      style={{
        backgroundColor: bg,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 3,
      }}
    >
      <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color, textTransform: "uppercase" }}>
        {s.replace(/_/g, " ")}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 38,
    paddingHorizontal: 34,
    fontFamily: "Helvetica",
    fontSize: 8.8,
    lineHeight: 1.4,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  headerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: "#1e3a8a",
  },
  logo: {
    width: 96,
    height: 34,
    objectFit: "contain",
  },
  headerRight: {
    alignItems: "flex-end",
  },
  docTitle: {
    fontSize: 13.5,
    fontFamily: "Helvetica-Bold",
    color: "#1e3a8a",
    letterSpacing: 0.4,
  },
  docMeta: {
    fontSize: 8,
    color: "#64748b",
    marginTop: 2,
  },
  noticeBanner: {
    backgroundColor: "#f8fafc",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  noticeText: {
    fontSize: 8.2,
    color: "#334155",
  },
  sectionHeader: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#1e3a8a",
    marginBottom: 5,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  table: {
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 10,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
  },
  tableRowLast: {
    flexDirection: "row",
  },
  cellLabel: {
    width: "21%",
    backgroundColor: "#f8fafc",
    paddingVertical: 4.5,
    paddingHorizontal: 7,
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    color: "#334155",
    borderRightWidth: 0.5,
    borderRightColor: "#e2e8f0",
  },
  cellValue: {
    width: "29%",
    paddingVertical: 4.5,
    paddingHorizontal: 7,
    fontSize: 8.3,
    color: "#0f172a",
    borderRightWidth: 0.5,
    borderRightColor: "#e2e8f0",
  },
  cellValueWide: {
    width: "79%",
    paddingVertical: 4.5,
    paddingHorizontal: 7,
    fontSize: 8.3,
    color: "#0f172a",
  },
  reasonHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
    borderBottomWidth: 0.75,
    borderBottomColor: "#cbd5e1",
  },
  reasonColHead: {
    width: "50%",
    paddingVertical: 4,
    paddingHorizontal: 8,
    fontFamily: "Helvetica-Bold",
    fontSize: 8.2,
    color: "#1e293b",
  },
  reasonRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
  },
  reasonCell: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 3.5,
    paddingHorizontal: 8,
    borderRightWidth: 0.5,
    borderRightColor: "#e2e8f0",
  },
  qBlock: {
    marginBottom: 5.5,
  },
  qLabel: {
    fontSize: 8.2,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
    marginBottom: 2,
  },
  qAnswerBox: {
    backgroundColor: "#f8fafc",
    borderWidth: 0.5,
    borderColor: "#e2e8f0",
    borderRadius: 3,
    paddingVertical: 3.5,
    paddingHorizontal: 6,
    fontSize: 8.2,
    color: "#0f172a",
    minHeight: 16,
  },
  frustrationRow: {
    flexDirection: "row",
    gap: 6,
  },
  frustrationBox: {
    flex: 1,
    backgroundColor: "#f8fafc",
    borderWidth: 0.5,
    borderColor: "#e2e8f0",
    borderRadius: 3,
    paddingVertical: 3.5,
    paddingHorizontal: 6,
    fontSize: 8,
  },
  card: {
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    marginBottom: 11,
    overflow: "hidden",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 0.75,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  cardTitle: {
    fontSize: 9.8,
    fontFamily: "Helvetica-Bold",
    color: "#1e3a8a",
  },
  cardBody: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  inlineCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 5,
    marginBottom: 6,
  },
  inlineCheckItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  assetGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 6,
    marginBottom: 6,
  },
  assetCell: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 5,
    paddingRight: 8,
  },
  assetStatusText: {
    fontSize: 7.5,
    color: "#475569",
    marginLeft: 4,
  },
  commentBox: {
    backgroundColor: "#f8fafc",
    borderWidth: 0.5,
    borderColor: "#e2e8f0",
    borderRadius: 3,
    padding: 6,
    marginTop: 4,
    marginBottom: 6,
    minHeight: 24,
    fontSize: 8.2,
  },
  signGrid: {
    flexDirection: "row",
    borderTopWidth: 0.75,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
    marginTop: 4,
    gap: 10,
  },
  signCol: {
    flex: 1,
  },
  signLabel: {
    fontSize: 7.2,
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 1.5,
  },
  signValue: {
    fontSize: 8.3,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  obligationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
    fontSize: 8.2,
  },
  footerFixed: {
    position: "absolute",
    bottom: 16,
    left: 34,
    right: 34,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.5,
    borderTopColor: "#cbd5e1",
    paddingTop: 5,
    fontSize: 7.5,
    color: "#64748b",
  },
  legalNotes: {
    marginTop: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    padding: 8,
    gap: 4,
  },
  legalLine: {
    fontSize: 8,
    color: "#334155",
  },
});

export function ExitClearancePdfDocument({ exitCase }: { exitCase: ExitCase }) {
  const empName = exitCase.user?.name || "Staff Member";
  const includeInterview = Boolean(exitCase.interview_answers || exitCase.permissions?.can_review_interview);
  const reasons = exitCase.reasons_for_leaving || [];
  const answers = exitCase.interview_answers || {};
  const frustrations = answers.q3_frustrations || ["", "", ""];
  const obligations = exitCase.finance_obligations || [];
  const ictItems = exitCase.ict_assets_checklist || [];
  const hrItems = exitCase.hr_assets_checklist || [];
  const assignedGadgets = exitCase.assigned_gadgets || [];

  const totalPages = includeInterview ? 3 : 2;

  return (
    <Document title={`Exit Offboarding Record - ${empName}`}>
      {includeInterview && (
        <Page size="A4" style={styles.page}>
          <View style={styles.headerBar}>
            <Image src={COMPANY_LOGO_URL} style={styles.logo} />
            <View style={styles.headerRight}>
              <Text style={styles.docTitle}>EXIT INTERVIEW FORM</Text>
              <Text style={styles.docMeta}>
                Confidential HR Record · Exit Date: {formatPdfDate(exitCase.exit_date)}
              </Text>
            </View>
          </View>

          <View style={styles.table}>
            <View style={styles.tableRow}>
              <Text style={styles.cellLabel}>Employee Name</Text>
              <Text style={styles.cellValue}>{empName}</Text>
              <Text style={styles.cellLabel}>Employment Date</Text>
              <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
                {formatPdfDate(exitCase.user?.date_joined)}
              </Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.cellLabel}>Job Title</Text>
              <Text style={styles.cellValue}>
                {exitCase.user?.job_title || exitCase.user?.role || "—"}
              </Text>
              <Text style={styles.cellLabel}>Exit Date</Text>
              <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
                {formatPdfDate(exitCase.exit_date)}
              </Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.cellLabel}>Department</Text>
              <Text style={styles.cellValueWide}>{exitCase.user?.department || "—"}</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.cellLabel}>Contact Address</Text>
              <Text style={styles.cellValueWide}>{exitCase.contact_address || "—"}</Text>
            </View>
            <View style={styles.tableRowLast}>
              <Text style={styles.cellLabel}>Phone Numbers</Text>
              <Text style={styles.cellValue}>
                {exitCase.phone_numbers || exitCase.user?.mobile_phone || exitCase.user?.phone || "—"}
              </Text>
              <Text style={styles.cellLabel}>Email Address</Text>
              <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
                {exitCase.personal_email_snapshot || exitCase.user?.personal_email || exitCase.user?.email || "—"}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionHeader}>Reason for Leaving</Text>
          <View style={styles.table}>
            <View style={styles.reasonHeaderRow}>
              <Text style={[styles.reasonColHead, { borderRightWidth: 0.5, borderRightColor: "#cbd5e1" }]}>
                Voluntary
              </Text>
              <Text style={styles.reasonColHead}>Involuntary</Text>
            </View>
            {VOLUNTARY_OPTIONS.map((volOpt, idx) => {
              const invOpt = INVOLUNTARY_OPTIONS[idx];
              const volChecked =
                exitCase.exit_category === "voluntary" && reasons.includes(volOpt);
              const invChecked =
                exitCase.exit_category === "involuntary" && reasons.includes(invOpt);
              return (
                <View
                  key={idx}
                  style={idx === VOLUNTARY_OPTIONS.length - 1 ? styles.tableRowLast : styles.reasonRow}
                >
                  <View style={styles.reasonCell}>
                    <CheckboxBox checked={volChecked} />
                    <Text style={{ fontSize: 8.2 }}>{volOpt}</Text>
                  </View>
                  <View style={[styles.reasonCell, { borderRightWidth: 0 }]}>
                    <CheckboxBox checked={invChecked} />
                    <Text style={{ fontSize: 8.2 }}>{invOpt}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          <Text style={styles.sectionHeader}>Questionnaire (Filled by Employee)</Text>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>1. What are your primary reasons for leaving?</Text>
            <Text style={styles.qAnswerBox}>{answers.q1_primary_reasons || "—"}</Text>
          </View>

          <View style={styles.qBlock}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
              <Text style={styles.qLabel}>2. Did you find any aspect of your job satisfying?</Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={styles.inlineCheckItem}>
                  <CheckboxBox checked={answers.q2_satisfying_aspect === "yes"} />
                  <Text style={{ fontSize: 8 }}>Yes</Text>
                </View>
                <View style={styles.inlineCheckItem}>
                  <CheckboxBox checked={answers.q2_satisfying_aspect === "no"} />
                  <Text style={{ fontSize: 8 }}>No</Text>
                </View>
              </View>
            </View>
            <Text style={styles.qAnswerBox}>{answers.q2_details || "—"}</Text>
          </View>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>3. What 3 things did you find most frustrating about your job?</Text>
            <View style={styles.frustrationRow}>
              {[0, 1, 2].map((i) => (
                <Text key={i} style={styles.frustrationBox}>
                  {i === 0 ? "i)" : i === 1 ? "ii)" : "iii)"} {frustrations[i] || "—"}
                </Text>
              ))}
            </View>
          </View>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>4. Were there any company policies/procedures that made your work difficult?</Text>
            <Text style={styles.qAnswerBox}>{answers.q4_policies_difficult || "—"}</Text>
          </View>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>5. How much support did you get from your Line Manager/Immediate Supervisor?</Text>
            <Text style={styles.qAnswerBox}>{answers.q5_supervisor_support || "—"}</Text>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginBottom: 5.5 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.qLabel}>6. Consider returning to Aspom in the future?</Text>
              <Text style={styles.qAnswerBox}>{answers.q6_consider_returning || "—"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.qLabel}>7. Recommend Aspom to a friend?</Text>
              <Text style={styles.qAnswerBox}>{answers.q7_recommend_friend || "—"}</Text>
            </View>
          </View>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>8. Is there anything Aspom Travel Agency could have done to prevent you from leaving?</Text>
            <Text style={styles.qAnswerBox}>{answers.q8_prevent_leaving || "—"}</Text>
          </View>

          <View style={styles.qBlock}>
            <Text style={styles.qLabel}>9. How can we improve the role for the next person who would occupy it?</Text>
            <Text style={styles.qAnswerBox}>{answers.q9_improve_role || "—"}</Text>
          </View>

          <View style={{ flexDirection: "row", gap: 8, marginTop: 2 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.qLabel}>Employee Comments</Text>
              <Text style={styles.qAnswerBox}>{exitCase.employee_comments || "—"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.qLabel}>Interviewer&apos;s Comments</Text>
              <Text style={styles.qAnswerBox}>{exitCase.interviewer_comments || "—"}</Text>
            </View>
          </View>

          <View style={[styles.signGrid, { marginTop: 8 }]}>
            <View style={styles.signCol}>
              <Text style={styles.signLabel}>Employee&apos;s Digital Sign-Off</Text>
              <Text style={styles.signValue}>{empName}</Text>
            </View>
            <View style={styles.signCol}>
              <Text style={styles.signLabel}>Date</Text>
              <Text style={styles.signValue}>{formatPdfDate(exitCase.employee_signed_at)}</Text>
            </View>
            <View style={styles.signCol}>
              <Text style={styles.signLabel}>Interviewer&apos;s Sign-Off</Text>
              <Text style={styles.signValue}>{exitCase.interviewer?.name || "Pending"}</Text>
            </View>
            <View style={styles.signCol}>
              <Text style={styles.signLabel}>Date</Text>
              <Text style={styles.signValue}>{formatPdfDate(exitCase.interviewer_signed_at)}</Text>
            </View>
          </View>

          <View style={styles.footerFixed} fixed>
            <Text>Aspom Travel Agency — Confidential Exit Interview</Text>
            <Text>Page 1 of {totalPages}</Text>
          </View>
        </Page>
      )}

      <Page size="A4" style={styles.page}>
        <View style={styles.headerBar}>
          <Image src={COMPANY_LOGO_URL} style={styles.logo} />
          <View style={styles.headerRight}>
            <Text style={styles.docTitle}>EXIT CLEARANCE FORM</Text>
            <Text style={styles.docMeta}>
              {empName} · {exitCase.user?.department || "—"} · Exit Date: {formatPdfDate(exitCase.exit_date)}
            </Text>
          </View>
        </View>

        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>
            Kindly note that the sign-off of all relevant Department Heads is a pre-requisite for final clearance/payment of any outstanding benefits or salaries.
          </Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={styles.cellLabel}>Employee Name</Text>
            <Text style={styles.cellValue}>{empName}</Text>
            <Text style={styles.cellLabel}>Employment Date</Text>
            <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
              {formatPdfDate(exitCase.user?.date_joined)}
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text style={styles.cellLabel}>Department</Text>
            <Text style={styles.cellValue}>{exitCase.user?.department || "—"}</Text>
            <Text style={styles.cellLabel}>Job Title</Text>
            <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
              {exitCase.user?.job_title || exitCase.user?.role || "—"}
            </Text>
          </View>
          <View style={styles.tableRowLast}>
            <Text style={styles.cellLabel}>Exit Date</Text>
            <Text style={styles.cellValue}>
              {formatPdfDate(exitCase.exit_date)} ({String(exitCase.notice_type || "—").replace(/_/g, " ")})
            </Text>
            <Text style={styles.cellLabel}>Personal Email</Text>
            <Text style={[styles.cellValue, { borderRightWidth: 0 }]}>
              {exitCase.personal_email_snapshot || exitCase.user?.personal_email || exitCase.user?.email || "—"}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Employee&apos;s Department</Text>
            <StatusTag status={exitCase.department_status} />
          </View>
          <View style={styles.cardBody}>
            <Text>
              I confirm that <Text style={{ fontFamily: "Helvetica-Bold" }}>{empName}</Text> has successfully concluded tasks being worked upon and thoroughly handed over.
            </Text>
            <View style={styles.inlineCheckRow}>
              <View style={styles.inlineCheckItem}>
                <CheckboxBox checked={exitCase.department_tasks_handed_over === true} />
                <Text>Yes</Text>
              </View>
              <View style={styles.inlineCheckItem}>
                <CheckboxBox checked={exitCase.department_tasks_handed_over === false} />
                <Text>No</Text>
              </View>
            </View>
            {exitCase.department_notes ? (
              <Text style={styles.commentBox}>Remarks: {exitCase.department_notes}</Text>
            ) : null}
            <View style={styles.signGrid}>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Cleared By / Declined By</Text>
                <Text style={styles.signValue}>{exitCase.department_clearer?.name || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Job Title</Text>
                <Text style={styles.signValue}>{exitCase.department_cleared_job_title || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Signature &amp; Date</Text>
                <Text style={styles.signValue}>{formatPdfDate(exitCase.department_cleared_at)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Finance</Text>
            <StatusTag status={exitCase.finance_status} />
          </View>
          <View style={styles.cardBody}>
            <Text>
              <Text style={{ fontFamily: "Helvetica-Bold" }}>{empName}</Text> has outstanding financial obligations to Aspom Travel Agency:
            </Text>
            <View style={styles.inlineCheckRow}>
              <View style={styles.inlineCheckItem}>
                <CheckboxBox checked={exitCase.finance_has_obligations === true} />
                <Text>Yes</Text>
              </View>
              <View style={styles.inlineCheckItem}>
                <CheckboxBox checked={exitCase.finance_has_obligations === false} />
                <Text>No</Text>
              </View>
            </View>

            {obligations.length > 0 && (
              <View style={[styles.table, { marginBottom: 6 }]}>
                {obligations.map((ob, idx) => (
                  <View
                    key={idx}
                    style={idx === obligations.length - 1 ? [styles.obligationRow, { borderBottomWidth: 0 }] : styles.obligationRow}
                  >
                    <Text>
                      {idx + 1}. {ob.description.replace(/₦/g, "NGN ")}
                      {ob.settled ? " (Settled)" : ""}
                    </Text>
                    <Text style={{ fontFamily: "Helvetica-Bold" }}>
                      NGN {Number(ob.amount || 0).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {exitCase.finance_notes ? (
              <Text style={styles.commentBox}>Remarks: {exitCase.finance_notes}</Text>
            ) : null}

            <View style={styles.signGrid}>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Cleared By / Declined By</Text>
                <Text style={styles.signValue}>{exitCase.finance_clearer?.name || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Job Title</Text>
                <Text style={styles.signValue}>{exitCase.finance_cleared_job_title || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Signature &amp; Date</Text>
                <Text style={styles.signValue}>{formatPdfDate(exitCase.finance_cleared_at)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>ICT</Text>
            <StatusTag status={exitCase.ict_status} />
          </View>
          <View style={styles.cardBody}>
            <Text>
              Has <Text style={{ fontFamily: "Helvetica-Bold" }}>{empName}</Text> returned all Aspom Travel Agency&apos;s assets in his/her possession?
            </Text>

            <View style={styles.assetGrid}>
              {ictItems.map((item) => (
                <View key={item.key} style={styles.assetCell}>
                  <CheckboxBox checked={item.status === "returned"} />
                  <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 8.3 }}>{item.label}</Text>
                  <Text style={styles.assetStatusText}>
                    ({item.status.replace(/_/g, " ")})
                  </Text>
                </View>
              ))}
            </View>

            {assignedGadgets.length > 0 && (
              <View style={[styles.table, { marginBottom: 6 }]}>
                {assignedGadgets.map((g, idx) => (
                  <View
                    key={`${g.inventory_item_id}-${idx}`}
                    style={idx === assignedGadgets.length - 1 ? [styles.obligationRow, { borderBottomWidth: 0 }] : styles.obligationRow}
                  >
                    <Text>
                      {g.name} {g.asset_tag ? `(${g.asset_tag})` : ""}
                    </Text>
                    <Text>
                      {g.status.replace(/_/g, " ")}
                      {g.return_condition_rating ? ` · ${g.return_condition_rating}` : ""}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <Text style={styles.qLabel}>State of the Equipment (Comments)</Text>
            <Text style={styles.commentBox}>{exitCase.ict_equipment_comments || "—"}</Text>

            <View style={styles.signGrid}>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Cleared By / Declined By</Text>
                <Text style={styles.signValue}>{exitCase.ict_clearer?.name || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Job Title</Text>
                <Text style={styles.signValue}>{exitCase.ict_cleared_job_title || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Signature &amp; Date</Text>
                <Text style={styles.signValue}>{formatPdfDate(exitCase.ict_cleared_at)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.footerFixed} fixed>
          <Text>Aspom Travel Agency — Exit Clearance Form</Text>
          <Text>
            Page {includeInterview ? 2 : 1} of {totalPages}
          </Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <View style={styles.headerBar}>
          <Image src={COMPANY_LOGO_URL} style={styles.logo} />
          <View style={styles.headerRight}>
            <Text style={styles.docTitle}>EXIT CLEARANCE FORM — HR / ADMIN</Text>
            <Text style={styles.docMeta}>
              {empName} · Final Clearance &amp; Asset Verification
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>HR / Admin Final Clearance</Text>
            <StatusTag status={exitCase.hr_status} />
          </View>
          <View style={styles.cardBody}>
            <Text>
              Has <Text style={{ fontFamily: "Helvetica-Bold" }}>{empName}</Text> returned all Aspom Travel Agency&apos;s assets in his/her possession?
            </Text>

            <View style={styles.assetGrid}>
              {hrItems.map((item) => (
                <View key={item.key} style={styles.assetCell}>
                  <CheckboxBox checked={item.status === "returned"} />
                  <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 8.3 }}>{item.label}</Text>
                  <Text style={styles.assetStatusText}>
                    ({item.status.replace(/_/g, " ")})
                  </Text>
                </View>
              ))}
            </View>

            <Text style={[styles.qLabel, { marginTop: 4 }]}>Final Comment By HR / Admin</Text>
            <Text style={[styles.commentBox, { minHeight: 54 }]}>
              {exitCase.hr_final_comment || "—"}
            </Text>

            <View style={styles.signGrid}>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Name</Text>
                <Text style={styles.signValue}>{exitCase.hr_clearer?.name || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Post</Text>
                <Text style={styles.signValue}>{exitCase.hr_cleared_post || "—"}</Text>
              </View>
              <View style={styles.signCol}>
                <Text style={styles.signLabel}>Signature &amp; Date</Text>
                <Text style={styles.signValue}>{formatPdfDate(exitCase.hr_cleared_at)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.legalNotes}>
          <Text style={styles.legalLine}>
            • The original copy of this form is to be retained by the HR department while the exiting employee keeps a copy.
          </Text>
          <Text style={styles.legalLine}>
            • The ICT team is also to ensure that all electrical/mobile/electronic devices are received in working condition.
          </Text>
        </View>

        <View style={styles.footerFixed} fixed>
          <Text>Aspom Travel Agency — Exit Clearance Form</Text>
          <Text>
            Page {totalPages} of {totalPages}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

export function ExitClearanceDownloadButton({
  exitCase,
  variant = "outline",
}: {
  exitCase: ExitCase;
  variant?: "default" | "outline" | "secondary";
}) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const blob = await pdf(<ExitClearancePdfDocument exitCase={exitCase} />).toBlob();
      const safeName = (exitCase.user?.name || "staff").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      saveAs(blob, `exit-clearance-${safeName}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Button type="button" variant={variant} size="sm" onClick={handleDownload} disabled={downloading}>
      {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
      Download Clearance PDF
    </Button>
  );
}
