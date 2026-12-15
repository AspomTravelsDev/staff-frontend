"use client";

import { useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createInterviewTestSession } from "@/lib/api/interview-test";
import { getRecruitmentRole } from "@/lib/api/recruitment";
import type { InterviewTestSession, InterviewTestTemplate } from "@/lib/types/interview-test";
import type { RecruitmentCandidate, RecruitmentRole } from "@/lib/types/recruitment";

export function SendInterviewTestDialog({
  departments,
  templates,
  roles,
  onCreated,
}: {
  departments: string[];
  templates: InterviewTestTemplate[];
  roles: RecruitmentRole[];
  onCreated: (session: InterviewTestSession) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"standalone" | "recruitment">(
    roles.length > 0 ? "recruitment" : "standalone"
  );
  const [department, setDepartment] = useState(
    templates[0]?.department ?? departments[0] ?? ""
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id ?? "");
  const [roleCandidates, setRoleCandidates] = useState<RecruitmentCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const allDepartments = Array.from(
    new Set([...departments, ...templates.map((t) => t.department)])
  );
  const hasTemplateForDept = templates.some((t) => t.department === department);

  useEffect(() => {
    if (!open || mode !== "recruitment" || !selectedRoleId) return;
    let cancelled = false;
    setLoadingCandidates(true);
    getRecruitmentRole(selectedRoleId)
      .then((res) => {
        if (cancelled) return;
        const list = res.candidates ?? [];
        setRoleCandidates(list);
        if (list.length > 0) {
          setSelectedCandidateId(list[0].id);
          if (res.role?.department) {
            setDepartment(res.role.department);
          }
        } else {
          setSelectedCandidateId("");
        }
      })
      .catch(() => {
        if (!cancelled) setRoleCandidates([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCandidates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, selectedRoleId]);

  useEffect(() => {
    if (mode !== "recruitment") return;
    const candidate = roleCandidates.find((c) => c.id === selectedCandidateId);
    if (candidate) {
      setName(candidate.name);
      setEmail(candidate.email ?? "");
      setPhone(candidate.phone ?? "");
    }
  }, [selectedCandidateId, roleCandidates, mode]);

  function handleOpenChange(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (!next) {
      setError("");
      if (mode === "standalone") {
        setName("");
        setEmail("");
        setPhone("");
      }
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (!hasTemplateForDept) {
      setError(`No test template is configured for ${department} yet. Create one in the Department Templates tab first.`);
      return;
    }

    if (mode === "recruitment" && !selectedCandidateId) {
      setError("Select an applicant from the recruitment role.");
      return;
    }
    if (!name.trim() || !email.trim()) {
      setError("Applicant name and email are required.");
      return;
    }

    setBusy(true);
    const result = await createInterviewTestSession({
      department,
      candidate_id: mode === "recruitment" ? selectedCandidateId : undefined,
      applicant_name: name.trim(),
      applicant_email: email.trim(),
      applicant_phone: phone.trim() || undefined,
    });
    setBusy(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    if (result.email_sent === false && result.email_error) {
      toast.warning(result.email_error);
    } else {
      toast.success("Interview test invitation sent");
    }

    onCreated(result.data);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Send />
          Send interview test
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send Online Interview Test</DialogTitle>
          <DialogDescription>
            Select an applicant and their department or track. They will receive an email link to complete the timed test.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {roles.length > 0 && (
            <div className="space-y-2">
              <Label>Applicant source</Label>
              <RadioGroup
                value={mode}
                onValueChange={(v) => {
                  setMode(v as "standalone" | "recruitment");
                  setError("");
                  if (v === "standalone") {
                    setName("");
                    setEmail("");
                    setPhone("");
                  }
                }}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="recruitment" id="src-recruitment" />
                  <Label htmlFor="src-recruitment" className="cursor-pointer font-normal">
                    Recruitment applicant
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="standalone" id="src-standalone" />
                  <Label htmlFor="src-standalone" className="cursor-pointer font-normal">
                    Standalone applicant
                  </Label>
                </div>
              </RadioGroup>
            </div>
          )}

          {mode === "recruitment" && roles.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="send-role">Recruitment role</Label>
                <Select value={selectedRoleId} onValueChange={setSelectedRoleId}>
                  <SelectTrigger id="send-role">
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="send-candidate">Applicant</Label>
                <Select
                  value={selectedCandidateId}
                  onValueChange={setSelectedCandidateId}
                  disabled={loadingCandidates || roleCandidates.length === 0}
                >
                  <SelectTrigger id="send-candidate">
                    <SelectValue
                      placeholder={
                        loadingCandidates
                          ? "Loading…"
                          : roleCandidates.length === 0
                            ? "No applicants"
                            : "Select applicant"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {roleCandidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="send-department">Department / Track</Label>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger id="send-department">
                <SelectValue placeholder="Select department or track" />
              </SelectTrigger>
              <SelectContent>
                {allDepartments.map((dept) => {
                  const configured = templates.some((t) => t.department === dept);
                  return (
                    <SelectItem key={dept} value={dept}>
                      {dept} {configured ? "" : "(No template yet)"}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {!hasTemplateForDept && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                No template configured for {department}. Save one in Department Templates first.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="send-name">Applicant name</Label>
              <Input
                id="send-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="send-email">Applicant email</Label>
              <Input
                id="send-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="applicant@example.com"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="send-phone">Phone (optional)</Label>
            <Input
              id="send-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234..."
            />
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !hasTemplateForDept}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />}
              Send test link
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
