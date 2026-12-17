"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addDays, addMonths, format } from "date-fns";
import { AlertTriangle, ArrowRight, Calendar, CheckCircle2, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { submitResignation, type ExitInterviewAnswers } from "@/lib/api/exit-cases";
import type { User } from "@/types/user-types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const VOLUNTARY_REASONS = [
  "Another Position",
  "Personal Reasons",
  "Relocation",
  "Retirement",
  "Educational Pursuit",
  "Other",
];

const NOTICE_LABELS = {
  "2_weeks": "2 Weeks Notice",
  "1_month": "1 Month Notice",
  immediate_no_pay: "Leave Immediately (Without Notice)",
} as const;

export function ResignationForm({
  user,
  onBack,
  onSuccess,
}: {
  user: User;
  onBack?: () => void;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [stage, setStage] = useState<"details" | "interview" | "review">("details");

  // Stage 1: Resignation Details
  const [noticeType, setNoticeType] = useState<"2_weeks" | "1_month" | "immediate_no_pay">("1_month");
  const [personalEmail, setPersonalEmail] = useState(user.personal_email || "");
  const [contactAddress, setContactAddress] = useState("");
  const [phoneNumbers, setPhoneNumbers] = useState(user.mobile_phone || user.phone || "");
  const [reasons, setReasons] = useState<string[]>([]);
  const [otherReason, setOtherReason] = useState("");
  const [resignationNote, setResignationNote] = useState("");

  // Stage 2: Exit Interview
  const [answers, setAnswers] = useState<ExitInterviewAnswers>({
    q1_primary_reasons: "",
    q2_satisfying_aspect: "",
    q2_details: "",
    q3_frustrations: ["", "", ""],
    q4_policies_difficult: "",
    q5_supervisor_support: "",
    q6_consider_returning: "",
    q7_recommend_friend: "",
    q8_prevent_leaving: "",
    q9_improve_role: "",
  });
  const [employeeComments, setEmployeeComments] = useState("");

  const computedExitDate = (() => {
    const today = new Date();
    if (noticeType === "2_weeks") return format(addDays(today, 14), "dd MMM yyyy");
    if (noticeType === "1_month") return format(addMonths(today, 1), "dd MMM yyyy");
    return format(today, "dd MMM yyyy");
  })();

  const toggleReason = (reason: string) => {
    setReasons((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  };

  const handleDetailsNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalEmail.trim()) {
      toast.error("Please provide your personal email so your signed clearance copy can be sent.");
      return;
    }
    setStage("interview");
  };

  const handleInterviewNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answers.q1_primary_reasons?.trim()) {
      toast.error("Please answer Question 1 (primary reasons for leaving) before continuing.");
      return;
    }
    setStage("review");
  };

  const handleFinalConfirm = () => {
    startTransition(async () => {
      const res = await submitResignation({
        notice_type: noticeType,
        personal_email: personalEmail.trim(),
        contact_address: contactAddress.trim() || null,
        phone_numbers: phoneNumbers.trim() || null,
        reasons_for_leaving: reasons,
        other_reason_details: otherReason.trim() || null,
        resignation_note: resignationNote.trim() || null,
        interview_answers: answers,
        employee_comments: employeeComments.trim() || null,
      });

      if (res.error) {
        toast.error(res.error);
        setStage("review");
        return;
      }

      toast.success("Resignation & Exit Interview submitted. Offboarding clearance has been initiated.");
      onSuccess?.();
      router.refresh();
    });
  };

  const frustrations = answers.q3_frustrations || ["", "", ""];

  if (stage === "review") {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border p-4 space-y-2.5 text-sm">
          <div className="font-semibold">Final Confirmation — Review Before Submitting</div>
          <div className="grid gap-1.5 text-xs sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">Notice Period:</span>{" "}
              <strong>{NOTICE_LABELS[noticeType]}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Computed Exit Date:</span>{" "}
              <strong>{computedExitDate}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Personal Email:</span>{" "}
              <strong>{personalEmail.trim()}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Exit Interview:</span>{" "}
              <strong className="text-emerald-700 dark:text-emerald-300">Completed</strong>
            </div>
          </div>
        </div>

        {noticeType === "immediate_no_pay" && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/50 bg-destructive/10 p-3.5 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Final Warning:</strong> You selected <strong>Leave Immediately (Without Notice)</strong>. Upon confirmation, your separation will be processed <strong>without pay</strong> and your account will be <strong>added to the company blacklist</strong>.
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={isPending} onClick={() => setStage("interview")}>
            Back to Interview
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={handleFinalConfirm}
          >
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
            Confirm &amp; Submit Resignation
          </Button>
        </div>
      </div>
    );
  }

  if (stage === "interview") {
    return (
      <form onSubmit={handleInterviewNext} className="space-y-4">
        <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Step 2 of 2: Complete the confidential <strong>Exit Interview Questionnaire</strong> before offboarding is initiated. Responses are visible only to HR and Executive Management.
        </div>

        <div className="space-y-1.5">
          <Label>1. What are your primary reasons for leaving? *</Label>
          <Textarea
            rows={2}
            required
            value={answers.q1_primary_reasons || ""}
            onChange={(e) => setAnswers({ ...answers, q1_primary_reasons: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label>2. Did you find any aspect of your job satisfying?</Label>
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5" role="radiogroup">
            {(["yes", "no"] as const).map((opt) => {
              const active = answers.q2_satisfying_aspect === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setAnswers({ ...answers, q2_satisfying_aspect: opt })}
                  className={`rounded px-3 py-1 text-xs font-medium capitalize transition ${
                    active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          <Textarea
            rows={2}
            placeholder="If Yes, which aspect? If No, why?"
            value={answers.q2_details || ""}
            onChange={(e) => setAnswers({ ...answers, q2_details: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <Label>3. What 3 things did you find most frustrating about your job?</Label>
          <div className="grid gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <Input
                key={idx}
                placeholder={`Item ${idx + 1}`}
                value={frustrations[idx] || ""}
                onChange={(e) => {
                  const next: [string, string, string] = [
                    frustrations[0] || "",
                    frustrations[1] || "",
                    frustrations[2] || "",
                  ];
                  next[idx] = e.target.value;
                  setAnswers({ ...answers, q3_frustrations: next });
                }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>4. Were there any company policies/procedures that made your work difficult?</Label>
          <Textarea
            rows={2}
            value={answers.q4_policies_difficult || ""}
            onChange={(e) => setAnswers({ ...answers, q4_policies_difficult: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <Label>5. How much support did you get from your Line Manager/Immediate Supervisor?</Label>
          <Textarea
            rows={2}
            value={answers.q5_supervisor_support || ""}
            onChange={(e) => setAnswers({ ...answers, q5_supervisor_support: e.target.value })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>6. Would you consider returning to Aspom Travel Agency in the future?</Label>
            <Input
              value={answers.q6_consider_returning || ""}
              onChange={(e) => setAnswers({ ...answers, q6_consider_returning: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>7. Would you recommend Aspom Travel Agency to a friend as a good place to work?</Label>
            <Input
              value={answers.q7_recommend_friend || ""}
              onChange={(e) => setAnswers({ ...answers, q7_recommend_friend: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>8. Is there anything Aspom Travel Agency could have done to prevent you from leaving?</Label>
          <Textarea
            rows={2}
            value={answers.q8_prevent_leaving || ""}
            onChange={(e) => setAnswers({ ...answers, q8_prevent_leaving: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <Label>9. How can we improve the role for the next person who would occupy it?</Label>
          <Textarea
            rows={2}
            value={answers.q9_improve_role || ""}
            onChange={(e) => setAnswers({ ...answers, q9_improve_role: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Employee Comments</Label>
          <Textarea
            rows={2}
            value={employeeComments}
            onChange={(e) => setEmployeeComments(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => setStage("details")}>
            Back
          </Button>
          <Button type="submit" variant={noticeType === "immediate_no_pay" ? "destructive" : "default"}>
            <Send className="mr-2 h-4 w-4" />
            Review &amp; Submit Resignation
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleDetailsNext} className="space-y-5">
      <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        Step 1 of 2: Provide your notice period and contact details. Next, you will complete the Exit Interview before offboarding starts.
      </div>

      <div className="space-y-3">
        <Label className="text-sm font-semibold">Notice Period</Label>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              value: "2_weeks" as const,
              title: "2 Weeks Notice",
              desc: "Standard 14-day notice period.",
            },
            {
              value: "1_month" as const,
              title: "1 Month Notice",
              desc: "Standard 1-month notice period.",
            },
            {
              value: "immediate_no_pay" as const,
              title: "Leave Immediately",
              desc: "No notice — without pay & added to blacklist.",
            },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setNoticeType(opt.value)}
              className={`rounded-lg border p-3 text-left transition ${
                noticeType === opt.value
                  ? opt.value === "immediate_no_pay"
                    ? "border-destructive bg-destructive/5 ring-1 ring-destructive"
                    : "border-primary bg-primary/5 ring-1 ring-primary"
                  : "hover:bg-muted/40"
              }`}
            >
              <div className="font-medium text-sm">{opt.title}</div>
              <div className="mt-1 text-xs text-muted-foreground">{opt.desc}</div>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <Calendar className="h-4 w-4 text-primary" />
          <span>
            Computed Exit Date: <strong className="text-foreground">{computedExitDate}</strong>
          </span>
        </div>

        {noticeType === "immediate_no_pay" && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Important:</strong> Leaving immediately without serving a 2-week or 1-month notice is{" "}
              <strong>without pay</strong> and will automatically add your profile to the company{" "}
              <strong>blacklist</strong>. You will still retain portal access today to return gadgets and complete clearance.
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="personal_email">Personal Email *</Label>
          <Input
            id="personal_email"
            type="email"
            required
            placeholder="you@example.com"
            value={personalEmail}
            onChange={(e) => setPersonalEmail(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Your signed Exit Clearance copy will be sent here.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone_numbers">Phone Numbers</Label>
          <Input
            id="phone_numbers"
            placeholder="+234 800 000 0000"
            value={phoneNumbers}
            onChange={(e) => setPhoneNumbers(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact_address">Contact Address</Label>
        <Input
          id="contact_address"
          placeholder="Current residential address"
          value={contactAddress}
          onChange={(e) => setContactAddress(e.target.value)}
        />
      </div>

      <div className="space-y-2.5">
        <Label className="text-sm font-semibold">Reason for Leaving (Voluntary)</Label>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {VOLUNTARY_REASONS.map((reason) => (
            <label
              key={reason}
              className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted/40"
            >
              <Checkbox
                checked={reasons.includes(reason)}
                onCheckedChange={() => toggleReason(reason)}
              />
              <span>{reason}</span>
            </label>
          ))}
        </div>
        {reasons.includes("Other") && (
          <Input
            placeholder="Please specify other reason..."
            value={otherReason}
            onChange={(e) => setOtherReason(e.target.value)}
          />
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="resignation_note">Resignation Note / Handover Summary</Label>
        <Textarea
          id="resignation_note"
          rows={3}
          placeholder="Optional note to HR and your department supervisor..."
          value={resignationNote}
          onChange={(e) => setResignationNote(e.target.value)}
        />
      </div>

      <div className="flex items-center justify-end gap-2">
        {onBack && (
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
        )}
        <Button type="submit">
          Next: Exit Interview
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </form>
  );
}
