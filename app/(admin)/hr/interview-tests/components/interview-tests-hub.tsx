"use client";

import { useState } from "react";
import { Copy, Eye, FileSpreadsheet, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { InterviewTestSession, InterviewTestTemplate } from "@/lib/types/interview-test";
import type { RecruitmentRole } from "@/lib/types/recruitment";
import { DepartmentTemplateEditor } from "./department-template-editor";
import {
  GradeInterviewTestSheet,
  interviewTestStatusBadge,
} from "./grade-interview-test-sheet";
import { SendInterviewTestDialog } from "./send-interview-test-dialog";

export function InterviewTestsHub({
  initialTemplates,
  initialSessions,
  departments,
  roles,
}: {
  initialTemplates: InterviewTestTemplate[];
  initialSessions: InterviewTestSession[];
  departments: string[];
  roles: RecruitmentRole[];
}) {
  const [templates, setTemplates] = useState<InterviewTestTemplate[]>(initialTemplates);
  const [sessions, setSessions] = useState<InterviewTestSession[]>(initialSessions);
  const [search, setSearch] = useState("");
  const [activeSession, setActiveSession] = useState<InterviewTestSession | null>(null);

  const filteredSessions = sessions.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.applicant_name.toLowerCase().includes(q) ||
      s.applicant_email.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  function handleTemplateSaved(saved: InterviewTestTemplate) {
    setTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === saved.id || t.department === saved.department);
      if (idx === -1) return [...prev, saved];
      return prev.map((t, i) => (i === idx ? saved : t));
    });
  }

  function handleSessionCreated(created: InterviewTestSession) {
    setSessions((prev) => [created, ...prev]);
  }

  function handleSessionUpdated(updated: InterviewTestSession) {
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setActiveSession(updated);
  }

  function copyTestLink(token: string) {
    const url = `${window.location.origin}/interview-test/${token}`;
    void navigator.clipboard.writeText(url);
    toast.success("Test link copied");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interview Tests</h1>
          <p className="text-sm text-muted-foreground">
            Manage department comprehension tests, send online test invitations, and grade written responses.
          </p>
        </div>
        <SendInterviewTestDialog
          departments={departments}
          templates={templates}
          roles={roles}
          onCreated={handleSessionCreated}
        />
      </div>

      <Tabs defaultValue="sessions" className="space-y-4">
        <TabsList>
          <TabsTrigger value="sessions" className="gap-2">
            <Users className="size-4" />
            Test Sessions ({sessions.length})
          </TabsTrigger>
          <TabsTrigger value="templates" className="gap-2">
            <FileSpreadsheet className="size-4" />
            Department Templates ({templates.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sessions">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Applicant Test Sessions</CardTitle>
                <CardDescription>
                  MCQs are graded automatically on submission; written answers are graded by HR.
                </CardDescription>
              </div>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search applicant or department..."
                className="sm:w-64"
              />
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Applicant</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Section 1 (MCQ)</TableHead>
                      <TableHead>Section 2 (Written)</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSessions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                          No interview test sessions found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredSessions.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>
                            <div className="font-medium">{s.applicant_name}</div>
                            <div className="text-xs text-muted-foreground">{s.applicant_email}</div>
                            {s.role && (
                              <div className="text-[11px] text-muted-foreground">
                                Role: {s.role.title}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{s.department}</TableCell>
                          <TableCell>{interviewTestStatusBadge(s.status)}</TableCell>
                          <TableCell className="tabular-nums">
                            {s.mcq_score !== null && s.mcq_max_score !== null
                              ? `${s.mcq_score} / ${s.mcq_max_score}`
                              : "—"}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {s.written_score !== null && s.written_max_score !== null
                              ? `${s.written_score} / ${s.written_max_score}`
                              : "—"}
                          </TableCell>
                          <TableCell className="tabular-nums font-medium">
                            {s.total_score_100 !== null ? `${s.total_score_100}%` : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => copyTestLink(s.token)}
                                title="Copy public test link"
                              >
                                <Copy className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setActiveSession(s)}
                              >
                                <Eye className="size-4" />
                                {s.status === "submitted" ? "Grade" : "View"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="templates">
          <DepartmentTemplateEditor
            departments={departments}
            templates={templates}
            onSaved={handleTemplateSaved}
          />
        </TabsContent>
      </Tabs>

      <GradeInterviewTestSheet
        session={activeSession}
        open={Boolean(activeSession)}
        onOpenChange={(open) => {
          if (!open) setActiveSession(null);
        }}
        onUpdated={handleSessionUpdated}
      />
    </div>
  );
}
