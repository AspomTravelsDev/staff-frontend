"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { submitExitInterview, type ExitCase, type ExitInterviewAnswers } from "@/lib/api/exit-cases";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ExitInterviewForm({ exitCase }: { exitCase: ExitCase }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const initial = exitCase.interview_answers || {};
  const [answers, setAnswers] = useState<ExitInterviewAnswers>({
    q1_primary_reasons: initial.q1_primary_reasons || "",
    q2_satisfying_aspect: initial.q2_satisfying_aspect || "",
    q2_details: initial.q2_details || "",
    q3_frustrations: initial.q3_frustrations || ["", "", ""],
    q4_policies_difficult: initial.q4_policies_difficult || "",
    q5_supervisor_support: initial.q5_supervisor_support || "",
    q6_consider_returning: initial.q6_consider_returning || "",
    q7_recommend_friend: initial.q7_recommend_friend || "",
    q8_prevent_leaving: initial.q8_prevent_leaving || "",
    q9_improve_role: initial.q9_improve_role || "",
  });
  const [employeeComments, setEmployeeComments] = useState(exitCase.employee_comments || "");

  const isLocked = exitCase.interview_status !== "pending";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await submitExitInterview(exitCase.id, {
        answers,
        employee_comments: employeeComments,
      });

      if (res.error) {
        toast.error(res.error);
        return;
      }

      toast.success("Exit interview submitted.");
      router.refresh();
    });
  };

  const frustrations = answers.q3_frustrations || ["", "", ""];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Exit Interview Questionnaire</CardTitle>
            <CardDescription>
              Responses are confidential and visible only to HR and Executive Management.
            </CardDescription>
          </div>
          {exitCase.interview_status !== "pending" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {exitCase.interview_status === "reviewed" ? "Reviewed by HR" : "Submitted"}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <Label>1. What are your primary reasons for leaving?</Label>
            <Textarea
              rows={2}
              disabled={isLocked}
              value={answers.q1_primary_reasons || ""}
              onChange={(e) => setAnswers({ ...answers, q1_primary_reasons: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label>2. Did you find any aspect of your job satisfying?</Label>
            <div className="flex gap-4">
              {(["yes", "no"] as const).map((opt) => (
                <label key={opt} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="q2_satisfying"
                    disabled={isLocked}
                    checked={answers.q2_satisfying_aspect === opt}
                    onChange={() => setAnswers({ ...answers, q2_satisfying_aspect: opt })}
                  />
                  <span className="capitalize">{opt}</span>
                </label>
              ))}
            </div>
            <Textarea
              rows={2}
              disabled={isLocked}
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
                  disabled={isLocked}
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
              disabled={isLocked}
              value={answers.q4_policies_difficult || ""}
              onChange={(e) => setAnswers({ ...answers, q4_policies_difficult: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>5. How much support did you get from your Line Manager/Immediate Supervisor?</Label>
            <Textarea
              rows={2}
              disabled={isLocked}
              value={answers.q5_supervisor_support || ""}
              onChange={(e) => setAnswers({ ...answers, q5_supervisor_support: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>6. Would you consider returning to Aspom Travel Agency in the future?</Label>
              <Input
                disabled={isLocked}
                value={answers.q6_consider_returning || ""}
                onChange={(e) => setAnswers({ ...answers, q6_consider_returning: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>7. Would you recommend Aspom Travel Agency to a friend as a good place to work?</Label>
              <Input
                disabled={isLocked}
                value={answers.q7_recommend_friend || ""}
                onChange={(e) => setAnswers({ ...answers, q7_recommend_friend: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>8. Is there anything Aspom Travel Agency could have done to prevent you from leaving?</Label>
            <Textarea
              rows={2}
              disabled={isLocked}
              value={answers.q8_prevent_leaving || ""}
              onChange={(e) => setAnswers({ ...answers, q8_prevent_leaving: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>9. How can we improve the role for the next person who would occupy it?</Label>
            <Textarea
              rows={2}
              disabled={isLocked}
              value={answers.q9_improve_role || ""}
              onChange={(e) => setAnswers({ ...answers, q9_improve_role: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Employee Comments</Label>
            <Textarea
              rows={3}
              disabled={isLocked}
              value={employeeComments}
              onChange={(e) => setEmployeeComments(e.target.value)}
            />
          </div>

          {!isLocked && (
            <div className="flex justify-end">
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {exitCase.interview_status === "submitted" ? "Update Exit Interview" : "Submit Exit Interview"}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
