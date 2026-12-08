"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createInterviewTestSession,
  getInterviewTestSessions,
  getInterviewTestTemplates,
} from "@/lib/api/interview-test";
import type { InterviewTestSession, InterviewTestTemplate } from "@/lib/types/interview-test";
import type { RecruitmentCandidate } from "@/lib/types/recruitment";
import {
  GradeInterviewTestSheet,
  interviewTestStatusBadge,
} from "../../../interview-tests/components/grade-interview-test-sheet";

export function CandidateInterviewTestPanel({
  candidate,
  defaultDepartment,
  onGraded,
}: {
  candidate: RecruitmentCandidate;
  defaultDepartment: string;
  onGraded?: () => void;
}) {
  const [templates, setTemplates] = useState<InterviewTestTemplate[]>([]);
  const [sessions, setSessions] = useState<InterviewTestSession[]>([]);
  const [department, setDepartment] = useState(defaultDepartment);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [activeSheet, setActiveSheet] = useState<InterviewTestSession | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getInterviewTestTemplates().catch(() => []),
      getInterviewTestSessions({ candidate_id: candidate.id }).catch(() => []),
    ])
      .then(([tpls, sess]) => {
        if (cancelled) return;
        setTemplates(tpls);
        setSessions(sess);
        if (!tpls.some((t) => t.department === defaultDepartment) && tpls[0]) {
          setDepartment(tpls[0].department);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [candidate.id, defaultDepartment]);

  const latest = sessions[0] ?? null;
  const hasTemplate = templates.some((t) => t.department === department);

  async function handleSend() {
    if (!candidate.email) {
      setError("Add an email address for this applicant before sending an interview test.");
      return;
    }
    setSending(true);
    setError("");
    const result = await createInterviewTestSession({
      department,
      candidate_id: candidate.id,
      applicant_name: candidate.name,
      applicant_email: candidate.email,
      applicant_phone: candidate.phone ?? undefined,
    });
    setSending(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    if (result.email_sent === false && result.email_error) {
      toast.warning(result.email_error);
    } else {
      toast.success("Interview test invitation sent");
    }
    setSessions((prev) => [result.data, ...prev]);
    onGraded?.();
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/interview-test/${token}`;
    void navigator.clipboard.writeText(url);
    toast.success("Test link copied");
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading online interview test…
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Online Interview Test</h3>
          <p className="text-xs text-muted-foreground">
            Send a timed comprehension + MCQ + written test link to {candidate.name}.
          </p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/hr/interview-tests">
            <ExternalLink className="size-3.5" />
            Manage templates
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label>Proposed department</Label>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger>
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent>
              {Array.from(new Set([defaultDepartment, ...templates.map((t) => t.department)])).map(
                (dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                    {templates.some((t) => t.department === dept) ? "" : " (No template)"}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>
        </div>
        <Button
          type="button"
          disabled={sending || !hasTemplate}
          onClick={() => void handleSend()}
        >
          {sending ? <Loader2 className="animate-spin" /> : <Send />}
          {latest ? "Send new test link" : "Send test link"}
        </Button>
      </div>

      {!hasTemplate && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          No template exists for {department} yet. Create one under{" "}
          <Link href="/hr/interview-tests" className="underline">
            HR → Interview Tests
          </Link>
          .
        </p>
      )}

      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

      {latest && (
        <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {interviewTestStatusBadge(latest.status)}
              <span className="text-xs text-muted-foreground">{latest.department}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => copyLink(latest.token)}
              >
                <Copy className="size-3.5" />
                Copy link
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveSheet(latest)}
              >
                {latest.status === "submitted" ? "Grade written answers" : "View / Grade"}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>
              MCQ:{" "}
              <strong className="text-foreground">
                {latest.mcq_score !== null && latest.mcq_max_score !== null
                  ? `${latest.mcq_score}/${latest.mcq_max_score}`
                  : "—"}
              </strong>
            </span>
            <span>
              Written:{" "}
              <strong className="text-foreground">
                {latest.written_score !== null && latest.written_max_score !== null
                  ? `${latest.written_score}/${latest.written_max_score}`
                  : "—"}
              </strong>
            </span>
            <span>
              Total:{" "}
              <strong className="text-foreground">
                {latest.total_score_100 !== null ? `${latest.total_score_100}%` : "—"}
              </strong>
            </span>
          </div>
        </div>
      )}

      <GradeInterviewTestSheet
        session={activeSheet}
        open={Boolean(activeSheet)}
        onOpenChange={(open) => {
          if (!open) setActiveSheet(null);
        }}
        onUpdated={(updated) => {
          setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          setActiveSheet(updated);
          onGraded?.();
        }}
      />
    </div>
  );
}
