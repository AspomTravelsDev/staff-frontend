"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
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
  ArrowUpDown,
  Ban,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Loader2,
  Mail,
  MoreHorizontal,
  UserCheck,
  UserPlus,
  Users,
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  promoteInterviewTestSession,
  resendInterviewTestInvite,
  revokeInterviewTestSession,
} from "@/lib/api/interview-test";
import type { InterviewTestSession, InterviewTestTemplate } from "@/lib/types/interview-test";
import type { RecruitmentRole } from "@/lib/types/recruitment";
import type { ExportColumn } from "@/lib/utils/export";
import { DepartmentTemplateEditor } from "./department-template-editor";
import {
  GradeInterviewTestSheet,
  interviewTestStatusBadge,
} from "./grade-interview-test-sheet";
import { SendInterviewTestDialog } from "./send-interview-test-dialog";

function formatSessionDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return "—";
  return format(parsed, "dd MMM yyyy");
}

const SESSION_EXPORT_COLUMNS: ExportColumn<InterviewTestSession>[] = [
  { header: "Applicant Name", key: "applicant_name" },
  { header: "Email", key: "applicant_email" },
  { header: "Phone", key: (s) => s.applicant_phone ?? "" },
  { header: "Department", key: "department" },
  { header: "Role", key: (s) => s.role?.title ?? "" },
  { header: "Status", key: "status" },
  {
    header: "MCQ Score",
    key: (s) =>
      s.mcq_score !== null && s.mcq_max_score !== null
        ? `${s.mcq_score}/${s.mcq_max_score}`
        : "",
  },
  {
    header: "Written Score",
    key: (s) =>
      s.written_score !== null && s.written_max_score !== null
        ? `${s.written_score}/${s.written_max_score}`
        : "",
  },
  {
    header: "Total (%)",
    key: (s) => (s.total_score_100 !== null ? `${s.total_score_100}%` : ""),
  },
  {
    header: "Result",
    key: (s) => (s.passed === null ? "" : s.passed ? "Pass" : "Fail"),
  },
  { header: "Invited At", key: (s) => formatSessionDate(s.invited_at ?? s.created_at) },
  { header: "Submitted At", key: (s) => formatSessionDate(s.submitted_at) },
];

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
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | InterviewTestSession["status"]>("all");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [activeSession, setActiveSession] = useState<InterviewTestSession | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<InterviewTestSession | null>(null);
  const [promoteTarget, setPromoteTarget] = useState<InterviewTestSession | null>(null);
  const [promoteRoleId, setPromoteRoleId] = useState<string>("");
  const [promoting, setPromoting] = useState(false);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const sessionDepartments = useMemo(
    () =>
      Array.from(
        new Set([...departments, ...sessions.map((s) => s.department)])
      ).sort((a, b) => a.localeCompare(b)),
    [departments, sessions]
  );

  const awaitingGradingCount = useMemo(
    () => sessions.filter((s) => s.status === "submitted").length,
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (departmentFilter !== "all" && s.department !== departmentFilter) return false;
      if (!q) return true;
      return (
        s.applicant_name.toLowerCase().includes(q) ||
        s.applicant_email.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        (s.role?.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [sessions, search, statusFilter, departmentFilter]);

  const kpis = useMemo(() => {
    const graded = filteredSessions.filter(
      (s) => s.status === "graded" && s.total_score_100 !== null
    );
    const passedCount = graded.filter((s) => s.passed === true).length;
    const passRate =
      graded.length > 0 ? `${Math.round((passedCount / graded.length) * 100)}%` : "—";
    const avgScore =
      graded.length > 0
        ? `${Math.round(
            graded.reduce((acc, s) => acc + Number(s.total_score_100 ?? 0), 0) / graded.length
          )}%`
        : "—";
    return {
      total: filteredSessions.length,
      awaiting: filteredSessions.filter((s) => s.status === "submitted").length,
      passRate,
      avgScore,
    };
  }, [filteredSessions]);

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
    setActiveSession((prev) => (prev?.id === updated.id ? updated : prev));
  }

  async function copyTestLink(token: string) {
    const url = `${window.location.origin}/interview-test/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Test link copied");
    } catch {
      toast.error("Could not copy test link");
    }
  }

  async function handleResendInvite(session: InterviewTestSession) {
    setBusySessionId(session.id);
    const res = await resendInterviewTestInvite(session.id);
    setBusySessionId(null);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Invitation email resent");
    handleSessionUpdated(res.data);
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setBusySessionId(revokeTarget.id);
    const res = await revokeInterviewTestSession(revokeTarget.id);
    setBusySessionId(null);
    setRevokeTarget(null);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Invitation revoked");
    handleSessionUpdated(res.data);
  }

  function openPromoteDialog(session: InterviewTestSession) {
    const matchingRole = roles.find((r) => r.department === session.department);
    setPromoteRoleId(matchingRole?.id ?? roles[0]?.id ?? "");
    setPromoteTarget(session);
  }

  async function confirmPromote() {
    if (!promoteTarget || !promoteRoleId) return;
    setPromoting(true);
    const res = await promoteInterviewTestSession(promoteTarget.id, promoteRoleId);
    setPromoting(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Applicant added to recruitment role");
    handleSessionUpdated(res.data);
    setPromoteTarget(null);
  }

  const columns = useMemo<ColumnDef<InterviewTestSession>[]>(
    () => [
      {
        accessorKey: "applicant_name",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Applicant
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div>
              <div className="font-medium">{s.applicant_name}</div>
              <div className="text-xs text-muted-foreground">{s.applicant_email}</div>
              {s.role && (
                <div className="text-[11px] text-muted-foreground">Role: {s.role.title}</div>
              )}
            </div>
          );
        },
      },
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
      },
      {
        accessorKey: "status",
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Status
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => interviewTestStatusBadge(row.original.status),
      },
      {
        id: "mcq_score",
        accessorFn: (s) => s.mcq_score ?? -1,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            MCQ
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const s = row.original;
          return (
            <span className="tabular-nums">
              {s.mcq_score !== null && s.mcq_max_score !== null
                ? `${s.mcq_score} / ${s.mcq_max_score}`
                : "—"}
            </span>
          );
        },
      },
      {
        id: "written_score",
        accessorFn: (s) => s.written_score ?? -1,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Written
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const s = row.original;
          return (
            <span className="tabular-nums">
              {s.written_score !== null && s.written_max_score !== null
                ? `${s.written_score} / ${s.written_max_score}`
                : "—"}
            </span>
          );
        },
      },
      {
        id: "total_score_100",
        accessorFn: (s) => s.total_score_100 ?? -1,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Total
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const s = row.original;
          if (s.total_score_100 === null) {
            return <span className="text-muted-foreground">—</span>;
          }
          return (
            <div className="flex items-center gap-1.5 tabular-nums font-medium">
              <span>{s.total_score_100}%</span>
              {s.passed !== null && (
                <Badge
                  variant="outline"
                  className={
                    s.passed
                      ? "border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300 text-[10px] px-1.5 py-0"
                      : "border-destructive/30 bg-destructive/10 text-destructive text-[10px] px-1.5 py-0"
                  }
                >
                  {s.passed ? "Pass" : "Fail"}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "timeline",
        accessorFn: (s) => s.submitted_at ?? s.invited_at ?? s.created_at,
        header: ({ column }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 h-8"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Timeline
            <ArrowUpDown className="ml-1.5 size-3.5" />
          </Button>
        ),
        cell: ({ row }) => {
          const s = row.original;
          if (s.submitted_at) {
            return (
              <div className="text-xs">
                <span className="text-muted-foreground">Submitted </span>
                <span className="tabular-nums">{formatSessionDate(s.submitted_at)}</span>
              </div>
            );
          }
          return (
            <div className="text-xs text-muted-foreground">
              <span>Invited </span>
              <span className="tabular-nums">{formatSessionDate(s.invited_at ?? s.created_at)}</span>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const s = row.original;
          const isBusy = busySessionId === s.id;
          const canResend = !["submitted", "graded"].includes(s.status);
          const canRevoke = !["submitted", "graded", "expired"].includes(s.status);
          const roleId = s.recruitment_role_id ?? s.candidate?.recruitment_role_id;

          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant={s.status === "submitted" ? "default" : "outline"}
                size="sm"
                onClick={() => setActiveSession(s)}
              >
                <Eye className="size-4" />
                {s.status === "submitted" ? "Grade" : "View"}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    disabled={isBusy}
                    aria-label={`More actions for ${s.applicant_name}`}
                  >
                    {isBusy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <MoreHorizontal className="size-4" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => void copyTestLink(s.token)}>
                    <Copy className="size-4" />
                    Copy test link
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      window.open(
                        `${window.location.origin}/interview-test/${s.token}`,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                  >
                    <ExternalLink className="size-4" />
                    Open public link
                  </DropdownMenuItem>
                  {canResend && (
                    <DropdownMenuItem onClick={() => void handleResendInvite(s)}>
                      <Mail className="size-4" />
                      Resend invite email
                    </DropdownMenuItem>
                  )}
                  {roleId ? (
                    <DropdownMenuItem asChild>
                      <Link href={`/hr/recruitment/${roleId}`}>
                        <UserCheck className="size-4" />
                        View in Recruitment
                      </Link>
                    </DropdownMenuItem>
                  ) : (
                    roles.length > 0 && (
                      <DropdownMenuItem onClick={() => openPromoteDialog(s)}>
                        <UserPlus className="size-4" />
                        Move to Recruitment Role
                      </DropdownMenuItem>
                    )
                  )}
                  {canRevoke && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setRevokeTarget(s)}
                      >
                        <Ban className="size-4" />
                        Revoke invite
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [busySessionId]
  );

  const table = useReactTable({
    data: filteredSessions,
    columns,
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
  const totalRows = filteredSessions.length;
  const startRow = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min(totalRows, (pageIndex + 1) * pageSize);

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

        <TabsContent value="sessions" className="space-y-4">
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">Matching Sessions</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{kpis.total}</p>
            </div>
            <div className="rounded-lg border bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">Awaiting Grading</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{kpis.awaiting}</p>
            </div>
            <div className="rounded-lg border bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">Pass Rate</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{kpis.passRate}</p>
            </div>
            <div className="rounded-lg border bg-card px-4 py-3">
              <p className="text-xs text-muted-foreground">Average Score</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums">{kpis.avgScore}</p>
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Applicant Test Sessions</CardTitle>
                <CardDescription>
                  MCQs are graded automatically on submission; written answers are graded by HR.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    table.setPageIndex(0);
                  }}
                  placeholder="Search applicant, role, or dept..."
                  aria-label="Search applicants or departments"
                  className="w-full sm:w-56"
                />
                <Select
                  value={departmentFilter}
                  onValueChange={(val) => {
                    setDepartmentFilter(val);
                    table.setPageIndex(0);
                  }}
                >
                  <SelectTrigger className="w-44" aria-label="Filter by department or track">
                    <SelectValue placeholder="All depts & tracks" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All depts &amp; tracks</SelectItem>
                    {sessionDepartments.map((dept) => (
                      <SelectItem key={dept} value={dept}>
                        {dept}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <TableExportButton
                  data={filteredSessions}
                  columns={SESSION_EXPORT_COLUMNS}
                  filename="interview-test-sessions"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter sessions by status">
                {(
                  [
                    { value: "all", label: "All" },
                    { value: "submitted", label: "Awaiting grading" },
                    { value: "in_progress", label: "In progress" },
                    { value: "invited", label: "Invited" },
                    { value: "graded", label: "Graded" },
                    { value: "expired", label: "Expired" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.value}
                    type="button"
                    size="sm"
                    variant={statusFilter === item.value ? "default" : "outline"}
                    aria-pressed={statusFilter === item.value}
                    onClick={() => {
                      setStatusFilter(item.value);
                      table.setPageIndex(0);
                    }}
                    className="h-8 text-xs"
                  >
                    {item.label}
                    {item.value === "submitted" && awaitingGradingCount > 0 && (
                      <span className="ml-1 rounded-full bg-background/20 px-1.5 py-0.5 text-[10px] tabular-nums">
                        {awaitingGradingCount}
                      </span>
                    )}
                  </Button>
                ))}
              </div>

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
                    {table.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                          No interview test sessions match your filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      table.getRowModel().rows.map((row) => (
                        <TableRow key={row.id}>
                          {row.getVisibleCells().map((cell) => (
                            <TableCell key={cell.id}>
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <div className="tabular-nums">
                  Showing {startRow}–{endRow} of {totalRows} session{totalRows === 1 ? "" : "s"}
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

      <AlertDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke interview test invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately expire the test link for{" "}
              <span className="font-medium text-foreground">{revokeTarget?.applicant_name}</span>.
              You can resend a fresh invitation later if needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmRevoke()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Revoke invite
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={Boolean(promoteTarget)}
        onOpenChange={(open) => {
          if (!open && !promoting) setPromoteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Move to Recruitment Role</DialogTitle>
            <DialogDescription>
              Add{" "}
              <span className="font-medium text-foreground">{promoteTarget?.applicant_name}</span>{" "}
              to a recruitment pipeline at the{" "}
              <span className="font-medium text-foreground">Online interview test</span> stage.
              Previous stages (CV screening and Call screening) will be marked as{" "}
              <span className="font-medium text-foreground">N/A</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="promote-role-select">Recruitment role</Label>
            <Select value={promoteRoleId} onValueChange={setPromoteRoleId}>
              <SelectTrigger id="promote-role-select">
                <SelectValue placeholder="Select recruitment role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.title} ({r.department})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={promoting}
              onClick={() => setPromoteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={promoting || !promoteRoleId}
              onClick={() => void confirmPromote()}
            >
              {promoting ? <Loader2 className="animate-spin" /> : <UserPlus className="size-4" />}
              Add to pipeline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
