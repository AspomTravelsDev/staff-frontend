"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { format } from "date-fns";
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableExportButton } from "@/components/ui/table-export-button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  ComprehensionPassageContent,
  ComprehensionPassageEditor,
  stripHtmlToText,
} from "@/components/interview-tests/comprehension-passage";
import { saveInterviewTestTemplate } from "@/lib/api/interview-test";
import type {
  InterviewTestMcqQuestion,
  InterviewTestTemplate,
  InterviewTestWrittenQuestion,
} from "@/lib/types/interview-test";
import type { ExportColumn } from "@/lib/utils/export";

type PendingAction =
  | { type: "back" }
  | { type: "switch"; department: string }
  | null;

const DEFAULT_TRACKS = ["Graduate Trainee", "General", "Internship"];
const CUSTOM_TRACK_VALUE = "__custom__";

const TEMPLATE_EXPORT_COLUMNS: ExportColumn<InterviewTestTemplate>[] = [
  { header: "Department", key: "department" },
  { header: "Title", key: "title" },
  { header: "MCQ Count", key: (t) => t.mcq_questions.length },
  { header: "Written Count", key: (t) => t.written_questions.length },
  {
    header: "Reading (mins)",
    key: (t) => Math.max(1, Math.round(t.reading_duration_seconds / 60)),
  },
  {
    header: "Test (mins)",
    key: (t) => Math.max(1, Math.round(t.test_duration_seconds / 60)),
  },
  { header: "Pass Mark (%)", key: "pass_mark" },
  { header: "Updated By", key: (t) => t.updater?.name ?? "" },
  {
    header: "Updated At",
    key: (t) => (t.updated_at ? format(new Date(t.updated_at), "dd MMM yyyy") : ""),
  },
];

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
    new Set([...departments, ...DEFAULT_TRACKS, ...templates.map((t) => t.department)])
  );

  const [view, setView] = useState<"list" | "edit">("list");
  const [isCreating, setIsCreating] = useState(false);
  const [editorTab, setEditorTab] = useState<"passage" | "mcqs" | "written">("passage");
  const [selectedDepartment, setSelectedDepartment] = useState<string>(
    allDepartments[0] ?? ""
  );
  const [useCustomTrack, setUseCustomTrack] = useState(false);
  const [customTrackName, setCustomTrackName] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [previewTemplate, setPreviewTemplate] = useState<InterviewTestTemplate | null>(null);
  const [showPreviewAnswers, setShowPreviewAnswers] = useState(false);
  const [duplicateSource, setDuplicateSource] = useState<InterviewTestTemplate | null>(null);
  const [duplicateTargetDept, setDuplicateTargetDept] = useState("");
  const skipNextLoadRef = useRef(false);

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
    if (!selectedDepartment) return;
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false;
      return;
    }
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
      setInstructions(
        "Read the comprehension passage carefully before proceeding to Section 1 (MCQs) and Section 2 (Written Questions)."
      );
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
    setIsDirty(false);
    setError("");
  }, [selectedDepartment, templates]);

  function openTemplateForEdit(dept: string) {
    setSelectedDepartment(dept);
    setUseCustomTrack(false);
    setCustomTrackName("");
    setIsCreating(false);
    setEditorTab("passage");
    setIsDirty(false);
    setError("");
    setView("edit");
  }

  function openNewTemplate() {
    const firstUnconfigured = allDepartments.find(
      (dept) => !templates.some((t) => t.department === dept)
    );
    const targetDept = firstUnconfigured ?? allDepartments[0] ?? "";
    setSelectedDepartment(targetDept);
    setUseCustomTrack(false);
    setCustomTrackName("");
    setIsCreating(true);
    setEditorTab("passage");
    setIsDirty(false);
    setError("");
    setView("edit");
  }

  function openDuplicateDialog(tpl: InterviewTestTemplate) {
    const firstOtherUnconfigured = allDepartments.find(
      (dept) => dept !== tpl.department && !templates.some((t) => t.department === dept)
    );
    const fallbackOther = allDepartments.find((dept) => dept !== tpl.department) ?? tpl.department;
    setDuplicateSource(tpl);
    setDuplicateTargetDept(firstOtherUnconfigured ?? fallbackOther);
  }

  function confirmDuplicate() {
    if (!duplicateSource || !duplicateTargetDept) return;
    skipNextLoadRef.current = true;
    setSelectedDepartment(duplicateTargetDept);
    setTitle(`${duplicateTargetDept} Interview Test`);
    setInstructions(duplicateSource.instructions ?? "");
    setComprehensionTitle(duplicateSource.comprehension_title ?? "");
    setComprehensionPassage(duplicateSource.comprehension_passage);
    setReadingMinutes(
      String(Math.max(1, Math.round(duplicateSource.reading_duration_seconds / 60)))
    );
    setTestMinutes(
      String(Math.max(1, Math.round(duplicateSource.test_duration_seconds / 60)))
    );
    setPassMark(String(duplicateSource.pass_mark ?? 60));
    setMcqs(
      duplicateSource.mcq_questions.map((q, i) => ({
        ...q,
        id: `mcq-${Date.now()}-${i}`,
        options: [...q.options],
      }))
    );
    setWritten(
      duplicateSource.written_questions.map((q, i) => ({
        ...q,
        id: `written-${Date.now()}-${i}`,
      }))
    );
    setIsCreating(true);
    setUseCustomTrack(false);
    setCustomTrackName("");
    setIsDirty(true);
    setEditorTab("passage");
    setError("");
    setDuplicateSource(null);
    setView("edit");
    toast.info(`Duplicated "${duplicateSource.department}" template into ${duplicateTargetDept}. Review and save.`);
  }

  function handleBack() {
    if (isDirty) {
      setPendingAction({ type: "back" });
      return;
    }
    setIsCreating(false);
    setUseCustomTrack(false);
    setCustomTrackName("");
    setView("list");
  }

  function handleDepartmentChange(nextDept: string) {
    if (nextDept === CUSTOM_TRACK_VALUE) {
      setUseCustomTrack(true);
      setCustomTrackName("");
      setIsDirty(true);
      return;
    }
    if (nextDept === selectedDepartment && !useCustomTrack) return;
    if (isDirty) {
      setPendingAction({ type: "switch", department: nextDept });
      return;
    }
    setUseCustomTrack(false);
    setCustomTrackName("");
    setSelectedDepartment(nextDept);
  }

  const effectiveDepartment = (useCustomTrack ? customTrackName : selectedDepartment).trim();

  function addMcq() {
    setIsDirty(true);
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
    setIsDirty(true);
    setMcqs((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addWritten() {
    setIsDirty(true);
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
    setIsDirty(true);
    setWritten((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError("");

    if (!effectiveDepartment) {
      setEditorTab("passage");
      setError("Enter a department or track name.");
      return;
    }

    const readingSecs = Math.max(30, Math.round(Number(readingMinutes) * 60));
    const testSecs = Math.max(60, Math.round(Number(testMinutes) * 60));

    if (!stripHtmlToText(comprehensionPassage)) {
      setEditorTab("passage");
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
        setEditorTab("mcqs");
        setError("Each MCQ must have at least 2 options.");
        return;
      }
      if (q.correct_option_index >= q.options.length) {
        setEditorTab("mcqs");
        setError("Select a valid correct option for every MCQ.");
        return;
      }
    }

    const cleanedWritten = written.filter((q) => q.question.trim() !== "");
    if (!cleanedMcqs.length && !cleanedWritten.length) {
      setEditorTab("mcqs");
      setError("Add at least one MCQ or written question.");
      return;
    }

    setBusy(true);
    const result = await saveInterviewTestTemplate({
      department: effectiveDepartment,
      title: title.trim() || `${effectiveDepartment} Interview Test`,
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

    setIsDirty(false);
    setIsCreating(false);
    setUseCustomTrack(false);
    setCustomTrackName("");
    toast.success(`Saved template for ${effectiveDepartment}`);
    onSaved(result.data);
    setView("list");
  }

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...templates].sort((a, b) => a.department.localeCompare(b.department));
    if (!q) return list;
    return list.filter(
      (t) =>
        t.department.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.comprehension_title ?? "").toLowerCase().includes(q)
    );
  }, [templates, search]);

  const templateColumns = useMemo<ColumnDef<InterviewTestTemplate>[]>(
    () => [
      {
        accessorKey: "department",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Department / Track
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => <span className="font-medium">{row.original.department}</span>,
      },
      {
        accessorKey: "title",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Title
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
      },
      {
        id: "questions",
        accessorFn: (t) => t.mcq_questions.length + t.written_questions.length,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Questions
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.mcq_questions.length} MCQ · {row.original.written_questions.length} Written
          </span>
        ),
      },
      {
        id: "timing",
        accessorFn: (t) => t.test_duration_seconds,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Timing &amp; Pass Mark
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const tpl = row.original;
          const readMins = Math.max(1, Math.round(tpl.reading_duration_seconds / 60));
          const testMins = Math.max(1, Math.round(tpl.test_duration_seconds / 60));
          return (
            <span className="tabular-nums">
              {readMins}m read · {testMins}m test · {tpl.pass_mark}%
            </span>
          );
        },
      },
      {
        accessorKey: "updated_at",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Last Updated
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const tpl = row.original;
          const updatedDate = tpl.updated_at
            ? format(new Date(tpl.updated_at), "dd MMM yyyy")
            : "—";
          return (
            <div className="text-sm text-muted-foreground">
              <div className="tabular-nums">{updatedDate}</div>
              {tpl.updater?.name && <div className="text-xs">{tpl.updater.name}</div>}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const tpl = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openTemplateForEdit(tpl.department)}
              >
                <Pencil className="size-3.5" />
                Edit
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`More actions for ${tpl.department} template`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem
                    onClick={() => {
                      setShowPreviewAnswers(false);
                      setPreviewTemplate(tpl);
                    }}
                  >
                    <Eye className="size-4" />
                    Preview as applicant
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openDuplicateDialog(tpl)}>
                    <Copy className="size-4" />
                    Duplicate to department
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [allDepartments, templates]
  );

  const table = useReactTable({
    data: filteredTemplates,
    columns: templateColumns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 10 },
    },
  });

  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const totalRows = filteredTemplates.length;
  const startRow = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(totalRows, (pageIndex + 1) * pageSize);

  if (view === "list") {
    return (
      <>
        <Card>
          <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Department Templates</CardTitle>
                <Badge variant="secondary" className="tabular-nums">
                  {templates.length}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Select a template to edit, preview as an applicant, or duplicate to another department.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  table.setPageIndex(0);
                }}
                placeholder="Search department, track, or title..."
                aria-label="Search department or track templates"
                className="w-full sm:w-56"
              />
              <TableExportButton
                data={filteredTemplates}
                columns={TEMPLATE_EXPORT_COLUMNS}
                filename="interview-test-templates"
              />
              <Button type="button" onClick={openNewTemplate} disabled={allDepartments.length === 0}>
                <Plus className="size-4" />
                New template
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {filteredTemplates.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center">
                <p className="text-sm font-medium">
                  {templates.length === 0
                    ? "No department templates saved yet"
                    : "No templates match your search"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {templates.length === 0
                    ? "Click \"New template\" to configure reading material and questions for a department."
                    : "Try a different department or title keyword."}
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      {table.getHeaderGroups().map((headerGroup) => (
                        <TableRow key={headerGroup.id}>
                          {headerGroup.headers.map((header) => (
                            <TableHead key={header.id}>
                              {header.isPlaceholder
                                ? null
                                : flexRender(header.column.columnDef.header, header.getContext())}
                            </TableHead>
                          ))}
                        </TableRow>
                      ))}
                    </TableHeader>
                    <TableBody>
                      {table.getRowModel().rows.map((row) => (
                        <TableRow key={row.id}>
                          {row.getVisibleCells().map((cell) => (
                            <TableCell key={cell.id}>
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                  <div className="tabular-nums">
                    Showing {startRow}–{endRow} of {totalRows} template{totalRows === 1 ? "" : "s"}
                  </div>
                  <div className="flex items-center gap-2">
                    <span>Rows per page</span>
                    <Select
                      value={String(pageSize)}
                      onValueChange={(val) => table.setPageSize(Number(val))}
                    >
                      <SelectTrigger className="h-8 w-16" aria-label="Rows per page">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[10, 25, 50].map((size) => (
                          <SelectItem key={size} value={String(size)}>
                            {size}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() => table.previousPage()}
                      disabled={!table.getCanPreviousPage()}
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() => table.nextPage()}
                      disabled={!table.getCanNextPage()}
                      aria-label="Next page"
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Preview as Applicant Dialog */}
        <Dialog
          open={Boolean(previewTemplate)}
          onOpenChange={(open) => {
            if (!open) setPreviewTemplate(null);
          }}
        >
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
            {previewTemplate && (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{previewTemplate.department}</Badge>
                    <Badge variant="outline" className="tabular-nums">
                      {Math.max(1, Math.round(previewTemplate.reading_duration_seconds / 60))}m read ·{" "}
                      {Math.max(1, Math.round(previewTemplate.test_duration_seconds / 60))}m test ·{" "}
                      {previewTemplate.pass_mark}% pass
                    </Badge>
                  </div>
                  <DialogTitle className="mt-1">{previewTemplate.title}</DialogTitle>
                  {previewTemplate.instructions && (
                    <DialogDescription>{previewTemplate.instructions}</DialogDescription>
                  )}
                </DialogHeader>

                <div className="space-y-5 py-2">
                  <div className="space-y-2 rounded-lg border bg-muted/30 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <BookOpen className="size-4 text-primary" />
                      {previewTemplate.comprehension_title || "Reading Material"}
                    </div>
                    <ComprehensionPassageContent content={previewTemplate.comprehension_passage} />
                  </div>

                  {previewTemplate.mcq_questions.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold">
                          Section 1: Multiple Choice ({previewTemplate.mcq_questions.length})
                        </h3>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setShowPreviewAnswers((v) => !v)}
                        >
                          {showPreviewAnswers ? "Hide answer key" : "Show answer key"}
                        </Button>
                      </div>
                      <div className="space-y-3">
                        {previewTemplate.mcq_questions.map((q, idx) => (
                          <div key={q.id} className="space-y-2 rounded-md border p-3 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium">
                                {idx + 1}. {q.question}
                              </p>
                              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                {q.points} pts
                              </span>
                            </div>
                            <ul className="space-y-1 pl-4 text-xs text-muted-foreground">
                              {q.options.map((opt, optIdx) => {
                                const isCorrect =
                                  showPreviewAnswers && optIdx === q.correct_option_index;
                                return (
                                  <li
                                    key={optIdx}
                                    className={
                                      isCorrect
                                        ? "font-semibold text-emerald-700 dark:text-emerald-400"
                                        : ""
                                    }
                                  >
                                    {String.fromCharCode(65 + optIdx)}. {opt}
                                    {isCorrect ? " ✓" : ""}
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {previewTemplate.written_questions.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold">
                        Section 2: Written Questions ({previewTemplate.written_questions.length})
                      </h3>
                      <div className="space-y-3">
                        {previewTemplate.written_questions.map((q, idx) => (
                          <div key={q.id} className="space-y-1.5 rounded-md border p-3 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium">
                                {idx + 1}. {q.question}
                              </p>
                              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                Max {q.max_points} pts
                              </span>
                            </div>
                            {q.guide && (
                              <p className="text-xs text-muted-foreground">
                                <strong>HR Guide:</strong> {q.guide}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setPreviewTemplate(null)}>
                    Close
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const dept = previewTemplate.department;
                      setPreviewTemplate(null);
                      openTemplateForEdit(dept);
                    }}
                  >
                    <Pencil className="size-3.5" />
                    Edit template
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Duplicate to Department Dialog */}
        <Dialog
          open={Boolean(duplicateSource)}
          onOpenChange={(open) => {
            if (!open) setDuplicateSource(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Duplicate Template</DialogTitle>
              <DialogDescription>
                Copy the passage, timing, and questions from{" "}
                <span className="font-medium text-foreground">{duplicateSource?.department}</span>{" "}
                into another department.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <Label htmlFor="dup-target-dept">Target department / track</Label>
              <Select value={duplicateTargetDept} onValueChange={setDuplicateTargetDept}>
                <SelectTrigger id="dup-target-dept">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {allDepartments.map((dept) => {
                    const hasSaved = templates.some((t) => t.department === dept);
                    return (
                      <SelectItem key={dept} value={dept}>
                        {hasSaved ? `${dept} (Overwrites existing)` : dept}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDuplicateSource(null)}>
                Cancel
              </Button>
              <Button type="button" onClick={confirmDuplicate} disabled={!duplicateTargetDept}>
                <Copy className="size-3.5" />
                Duplicate &amp; Edit
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6 pb-16">
      {/* Top Editor Action Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="ghost" size="sm" onClick={handleBack}>
              <ArrowLeft className="size-4" />
              Back to templates
            </Button>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">
                {isCreating
                  ? effectiveDepartment
                    ? `New Template: ${effectiveDepartment}`
                    : "New Department / Track Template"
                  : `${effectiveDepartment || selectedDepartment} Template`}
              </h2>
              {isDirty && (
                <Badge variant="outline" className="text-amber-700 border-amber-300 dark:text-amber-300 dark:border-amber-500/30">
                  Unsaved changes
                </Badge>
              )}
            </div>
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Save />}
            {busy ? "Saving…" : `Save ${effectiveDepartment || "new"} template`}
          </Button>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}

      <Tabs
        value={editorTab}
        onValueChange={(v) => setEditorTab(v as "passage" | "mcqs" | "written")}
        className="space-y-4"
      >
        <TabsList className="grid w-full grid-cols-3 sm:w-auto sm:inline-flex">
          <TabsTrigger value="passage">1. Passage &amp; Settings</TabsTrigger>
          <TabsTrigger value="mcqs">2. MCQs ({mcqs.length})</TabsTrigger>
          <TabsTrigger value="written">3. Written ({written.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="passage">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Passage &amp; Test Settings</CardTitle>
              <CardDescription>
                Configure the department, timing, instructions, and comprehension reading material.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor={useCustomTrack ? "tpl-custom-track" : "tpl-department"}>
                    Department / Track
                  </Label>
                  {useCustomTrack ? (
                    <div className="space-y-1">
                      <Input
                        id="tpl-custom-track"
                        required
                        value={customTrackName}
                        onChange={(e) => {
                          setIsDirty(true);
                          setCustomTrackName(e.target.value);
                        }}
                        placeholder="e.g. Management Trainee, NYSC..."
                      />
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => {
                          setUseCustomTrack(false);
                          setCustomTrackName("");
                        }}
                      >
                        Choose from list
                      </Button>
                    </div>
                  ) : (
                    <Select value={selectedDepartment} onValueChange={handleDepartmentChange}>
                      <SelectTrigger id="tpl-department" aria-label="Select department or track">
                        <SelectValue placeholder="Select department or track" />
                      </SelectTrigger>
                      <SelectContent>
                        {allDepartments.map((dept) => {
                          const hasSaved = templates.some((t) => t.department === dept);
                          return (
                            <SelectItem key={dept} value={dept}>
                              {hasSaved ? `${dept} (Saved)` : dept}
                            </SelectItem>
                          );
                        })}
                        <SelectItem value={CUSTOM_TRACK_VALUE}>+ Custom track…</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-1.5 sm:col-span-3">
                  <Label htmlFor="tpl-title">Test title</Label>
                  <Input
                    id="tpl-title"
                    required
                    value={title}
                    onChange={(e) => {
                      setIsDirty(true);
                      setTitle(e.target.value);
                    }}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-reading-mins">Reading time (mins)</Label>
                  <Input
                    id="tpl-reading-mins"
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={readingMinutes}
                    onChange={(e) => {
                      setIsDirty(true);
                      setReadingMinutes(e.target.value);
                    }}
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
                    onChange={(e) => {
                      setIsDirty(true);
                      setTestMinutes(e.target.value);
                    }}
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
                    onChange={(e) => {
                      setIsDirty(true);
                      setPassMark(e.target.value);
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-instructions">Instructions (optional)</Label>
                <Input
                  id="tpl-instructions"
                  value={instructions}
                  onChange={(e) => {
                    setIsDirty(true);
                    setInstructions(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-comp-title">Comprehension title (optional)</Label>
                <Input
                  id="tpl-comp-title"
                  value={comprehensionTitle}
                  onChange={(e) => {
                    setIsDirty(true);
                    setComprehensionTitle(e.target.value);
                  }}
                  placeholder="e.g. Case Study: Client Escalation Handling"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-comp-passage">Comprehension passage</Label>
                <ComprehensionPassageEditor
                  id="tpl-comp-passage"
                  value={comprehensionPassage}
                  onChange={(val) => {
                    setIsDirty(true);
                    setComprehensionPassage(val);
                  }}
                  placeholder="Paste or write the reading material that applicants will study during the timed reading phase..."
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="mcqs">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor={`mcq-q-${q.id}`}>Question {qIdx + 1}</Label>
                      <Input
                        id={`mcq-q-${q.id}`}
                        value={q.question}
                        onChange={(e) => updateMcq(qIdx, { question: e.target.value })}
                        placeholder="Enter question prompt..."
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="w-24 space-y-1.5">
                        <Label htmlFor={`mcq-pts-${q.id}`}>Points</Label>
                        <Input
                          id={`mcq-pts-${q.id}`}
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
                        aria-label={`Delete MCQ ${qIdx + 1}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          setIsDirty(true);
                          setMcqs((prev) => prev.filter((_, i) => i !== qIdx));
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  <RadioGroup
                    value={String(q.correct_option_index)}
                    onValueChange={(val) => updateMcq(qIdx, { correct_option_index: Number(val) })}
                    className="space-y-2"
                  >
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <RadioGroupItem
                          value={String(optIdx)}
                          id={`${q.id}-opt-${optIdx}`}
                          aria-label={`Mark option ${optIdx + 1} as correct`}
                        />
                        <Input
                          value={opt}
                          aria-label={`Question ${qIdx + 1} option ${optIdx + 1}`}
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
                            aria-label={`Delete option ${optIdx + 1}`}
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
        </TabsContent>

        <TabsContent value="written">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor={`written-q-${q.id}`}>Written Question {wIdx + 1}</Label>
                      <Textarea
                        id={`written-q-${q.id}`}
                        rows={2}
                        value={q.question}
                        onChange={(e) => updateWritten(wIdx, { question: e.target.value })}
                        placeholder="Enter written question prompt..."
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="w-24 space-y-1.5">
                        <Label htmlFor={`written-pts-${q.id}`}>Max pts</Label>
                        <Input
                          id={`written-pts-${q.id}`}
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
                        aria-label={`Delete written question ${wIdx + 1}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          setIsDirty(true);
                          setWritten((prev) => prev.filter((_, i) => i !== wIdx));
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`written-guide-${q.id}`}>HR grading guide (optional)</Label>
                    <Input
                      id={`written-guide-${q.id}`}
                      value={q.guide ?? ""}
                      onChange={(e) => updateWritten(wIdx, { guide: e.target.value })}
                      placeholder="Key points HR should look for when grading..."
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved template changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.type === "switch"
                ? `You have unsaved edits to the ${selectedDepartment} template. Switching to ${pendingAction.department} will discard them.`
                : `You have unsaved edits to the ${selectedDepartment} template. Going back to the template list will discard them.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!pendingAction) return;
                if (pendingAction.type === "back") {
                  setIsDirty(false);
                  setIsCreating(false);
                  setUseCustomTrack(false);
                  setCustomTrackName("");
                  setView("list");
                } else {
                  setUseCustomTrack(false);
                  setCustomTrackName("");
                  setSelectedDepartment(pendingAction.department);
                }
                setPendingAction(null);
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
