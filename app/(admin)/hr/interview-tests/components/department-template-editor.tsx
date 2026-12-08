"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveInterviewTestTemplate } from "@/lib/api/interview-test";
import type {
  InterviewTestMcqQuestion,
  InterviewTestTemplate,
  InterviewTestWrittenQuestion,
} from "@/lib/types/interview-test";

export function DepartmentTemplateEditor({
  departments,
  templates,
  onSaved,
}: {
  departments: string[];
  templates: InterviewTestTemplate[];
  onSaved: (template: InterviewTestTemplate) => void;
}) {
  const allDepartments = Array.from(
    new Set([...departments, ...templates.map((t) => t.department)])
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string>(
    allDepartments[0] ?? "Operations"
  );

  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [comprehensionTitle, setComprehensionTitle] = useState("");
  const [comprehensionPassage, setComprehensionPassage] = useState("");
  const [readingMinutes, setReadingMinutes] = useState("5");
  const [testMinutes, setTestMinutes] = useState("30");
  const [passMark, setPassMark] = useState("60");
  const [mcqs, setMcqs] = useState<InterviewTestMcqQuestion[]>([]);
  const [written, setWritten] = useState<InterviewTestWrittenQuestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const existing = templates.find((t) => t.department === selectedDepartment);
    if (existing) {
      setTitle(existing.title);
      setInstructions(existing.instructions ?? "");
      setComprehensionTitle(existing.comprehension_title ?? "");
      setComprehensionPassage(existing.comprehension_passage);
      setReadingMinutes(String(Math.max(1, Math.round(existing.reading_duration_seconds / 60))));
      setTestMinutes(String(Math.max(1, Math.round(existing.test_duration_seconds / 60))));
      setPassMark(String(existing.pass_mark ?? 60));
      setMcqs(existing.mcq_questions ?? []);
      setWritten(existing.written_questions ?? []);
    } else {
      setTitle(`${selectedDepartment} Interview Test`);
      setInstructions("Read the comprehension passage carefully before proceeding to Section 1 (MCQs) and Section 2 (Written Questions).");
      setComprehensionTitle("");
      setComprehensionPassage("");
      setReadingMinutes("5");
      setTestMinutes("30");
      setPassMark("60");
      setMcqs([
        {
          id: "mcq-1",
          question: "",
          options: ["", "", "", ""],
          correct_option_index: 0,
          points: 2,
        },
      ]);
      setWritten([
        {
          id: "written-1",
          question: "",
          guide: "",
          max_points: 10,
        },
      ]);
    }
    setError("");
  }, [selectedDepartment, templates]);

  function addMcq() {
    setMcqs((prev) => [
      ...prev,
      {
        id: `mcq-${Date.now()}`,
        question: "",
        options: ["", "", "", ""],
        correct_option_index: 0,
        points: 2,
      },
    ]);
  }

  function updateMcq(index: number, patch: Partial<InterviewTestMcqQuestion>) {
    setMcqs((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addWritten() {
    setWritten((prev) => [
      ...prev,
      {
        id: `written-${Date.now()}`,
        question: "",
        guide: "",
        max_points: 10,
      },
    ]);
  }

  function updateWritten(index: number, patch: Partial<InterviewTestWrittenQuestion>) {
    setWritten((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    const readingSecs = Math.max(30, Math.round(Number(readingMinutes) * 60));
    const testSecs = Math.max(60, Math.round(Number(testMinutes) * 60));

    if (!comprehensionPassage.trim()) {
      setError("Comprehension passage is required.");
      return;
    }

    const cleanedMcqs = mcqs
      .filter((q) => q.question.trim() !== "")
      .map((q) => ({
        ...q,
        options: q.options.map((o) => o.trim()).filter(Boolean),
      }));

    for (const q of cleanedMcqs) {
      if (q.options.length < 2) {
        setError("Each MCQ must have at least 2 options.");
        return;
      }
      if (q.correct_option_index >= q.options.length) {
        setError("Select a valid correct option for every MCQ.");
        return;
      }
    }

    const cleanedWritten = written.filter((q) => q.question.trim() !== "");
    if (!cleanedMcqs.length && !cleanedWritten.length) {
      setError("Add at least one MCQ or written question.");
      return;
    }

    setBusy(true);
    const result = await saveInterviewTestTemplate({
      department: selectedDepartment,
      title: title.trim() || `${selectedDepartment} Interview Test`,
      instructions: instructions.trim() || null,
      comprehension_title: comprehensionTitle.trim() || null,
      comprehension_passage: comprehensionPassage.trim(),
      reading_duration_seconds: readingSecs,
      test_duration_seconds: testSecs,
      pass_mark: Math.min(100, Math.max(0, Number(passMark) || 60)),
      mcq_questions: cleanedMcqs,
      written_questions: cleanedWritten,
    });
    setBusy(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    toast.success(`Saved template for ${selectedDepartment}`);
    onSaved(result.data);
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Department Test Template</CardTitle>
              <CardDescription>
                Configure the comprehension material, timing, Section 1 MCQs, and Section 2 written questions for each department.
              </CardDescription>
            </div>
            <div className="w-full sm:w-64">
              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {allDepartments.map((dept) => (
                    <SelectItem key={dept} value={dept}>
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tpl-title">Test title</Label>
              <Input
                id="tpl-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-reading-mins">Reading time (mins)</Label>
              <Input
                id="tpl-reading-mins"
                type="number"
                min={1}
                max={60}
                required
                value={readingMinutes}
                onChange={(e) => setReadingMinutes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-test-mins">Questions time (mins)</Label>
              <Input
                id="tpl-test-mins"
                type="number"
                min={1}
                max={240}
                required
                value={testMinutes}
                onChange={(e) => setTestMinutes(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="tpl-instructions">Instructions (optional)</Label>
              <Input
                id="tpl-instructions"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-pass-mark">Pass mark (%)</Label>
              <Input
                id="tpl-pass-mark"
                type="number"
                min={0}
                max={100}
                required
                value={passMark}
                onChange={(e) => setPassMark(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-comp-title">Comprehension title (optional)</Label>
            <Input
              id="tpl-comp-title"
              value={comprehensionTitle}
              onChange={(e) => setComprehensionTitle(e.target.value)}
              placeholder="e.g. Case Study: Client Escalation Handling"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tpl-comp-passage">Comprehension passage</Label>
            <Textarea
              id="tpl-comp-passage"
              rows={7}
              required
              value={comprehensionPassage}
              onChange={(e) => setComprehensionPassage(e.target.value)}
              placeholder="Paste or write the reading material that applicants will study during the timed reading phase..."
            />
          </div>
        </CardContent>
      </Card>

      {/* Section 1: MCQs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Section 1: Multiple Choice Questions (Auto-graded)</CardTitle>
            <CardDescription>Select the radio button next to the correct option for each question.</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addMcq}>
            <Plus className="size-4" />
            Add MCQ
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          {mcqs.length === 0 && (
            <p className="text-sm text-muted-foreground">No MCQs added yet.</p>
          )}
          {mcqs.map((q, qIdx) => (
            <div key={q.id} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label>Question {qIdx + 1}</Label>
                  <Input
                    value={q.question}
                    onChange={(e) => updateMcq(qIdx, { question: e.target.value })}
                    placeholder="Enter question prompt..."
                  />
                </div>
                <div className="w-24 space-y-1.5">
                  <Label>Points</Label>
                  <Input
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={q.points}
                    onChange={(e) => updateMcq(qIdx, { points: Number(e.target.value) || 1 })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 text-muted-foreground hover:text-destructive"
                  onClick={() => setMcqs((prev) => prev.filter((_, i) => i !== qIdx))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>

              <RadioGroup
                value={String(q.correct_option_index)}
                onValueChange={(val) => updateMcq(qIdx, { correct_option_index: Number(val) })}
                className="space-y-2"
              >
                {q.options.map((opt, optIdx) => (
                  <div key={optIdx} className="flex items-center gap-2">
                    <RadioGroupItem value={String(optIdx)} id={`${q.id}-opt-${optIdx}`} />
                    <Input
                      value={opt}
                      onChange={(e) => {
                        const nextOpts = [...q.options];
                        nextOpts[optIdx] = e.target.value;
                        updateMcq(qIdx, { options: nextOpts });
                      }}
                      placeholder={`Option ${optIdx + 1}`}
                    />
                    {q.options.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          const nextOpts = q.options.filter((_, i) => i !== optIdx);
                          const nextCorrect =
                            q.correct_option_index >= nextOpts.length ? 0 : q.correct_option_index;
                          updateMcq(qIdx, { options: nextOpts, correct_option_index: nextCorrect });
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </RadioGroup>

              {q.options.length < 6 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => updateMcq(qIdx, { options: [...q.options, ""] })}
                >
                  <Plus className="size-3.5" />
                  Add option
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Section 2: Written */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Section 2: Written Questions (HR-graded)</CardTitle>
            <CardDescription>Free-text questions graded manually by HR after submission.</CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={addWritten}>
            <Plus className="size-4" />
            Add written question
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          {written.length === 0 && (
            <p className="text-sm text-muted-foreground">No written questions added yet.</p>
          )}
          {written.map((q, wIdx) => (
            <div key={q.id} className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label>Written Question {wIdx + 1}</Label>
                  <Textarea
                    rows={2}
                    value={q.question}
                    onChange={(e) => updateWritten(wIdx, { question: e.target.value })}
                    placeholder="Enter written question prompt..."
                  />
                </div>
                <div className="w-24 space-y-1.5">
                  <Label>Max pts</Label>
                  <Input
                    type="number"
                    min={1}
                    value={q.max_points}
                    onChange={(e) => updateWritten(wIdx, { max_points: Number(e.target.value) || 10 })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 text-muted-foreground hover:text-destructive"
                  onClick={() => setWritten((prev) => prev.filter((_, i) => i !== wIdx))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label>HR grading guide (optional)</Label>
                <Input
                  value={q.guide ?? ""}
                  onChange={(e) => updateWritten(wIdx, { guide: e.target.value })}
                  placeholder="Key points HR should look for when grading..."
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}
          Save {selectedDepartment} template
        </Button>
      </div>
    </form>
  );
}
