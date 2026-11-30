"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ClipboardCheck, ClipboardList, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProbationEvaluation } from "@/lib/api/probation";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function statusBadge(status: ProbationEvaluation["status"]) {
  if (status === "pending_supervisor") {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Awaiting Your Evaluation
      </Badge>
    );
  }
  if (status === "pending_hr") {
    return (
      <Badge className="bg-blue-600 text-white hover:bg-blue-600">
        Submitted to HR
      </Badge>
    );
  }
  return (
    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
      Completed
    </Badge>
  );
}

export function SupervisorProbationClient({
  initialEvaluations,
}: {
  initialEvaluations: ProbationEvaluation[];
}) {
  const [tab, setTab] = useState<"pending" | "submitted">("pending");

  const filtered = useMemo(() => {
    if (tab === "pending") {
      return initialEvaluations.filter((e) => e.status === "pending_supervisor");
    }
    return initialEvaluations.filter((e) => e.status !== "pending_supervisor");
  }, [initialEvaluations, tab]);

  const pendingCount = initialEvaluations.filter(
    (e) => e.status === "pending_supervisor",
  ).length;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 pt-0">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Probation Evaluations</h1>
        <p className="text-sm text-muted-foreground">
          Review and submit probationary performance evaluations for staff in your department.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="pending">
                Pending My Review ({pendingCount})
              </TabsTrigger>
              <TabsTrigger value="submitted">
                Submitted / Completed ({initialEvaluations.length - pendingCount})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Staff Member</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                      <ClipboardList className="mx-auto mb-2 h-6 w-6 opacity-50" />
                      {tab === "pending"
                        ? "No probation evaluations awaiting your review."
                        : "No submitted probation evaluations yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell>
                        <p className="font-medium">{ev.employee?.name || "—"}</p>
                        <p className="text-xs text-muted-foreground">
                          {ev.employee?.staff_id}
                          {ev.employee?.department ? ` · ${ev.employee.department}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {ev.probation_record?.title || "Probation Review"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatDate(ev.probation_record?.end_date)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {ev.total_score !== null ? (
                          <span className="font-semibold">{ev.total_score} / 50</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>{statusBadge(ev.status)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" asChild variant={ev.status === "pending_supervisor" ? "default" : "outline"}>
                          <Link href={`/hr/probation/evaluations/${ev.id}`}>
                            {ev.status === "pending_supervisor" ? (
                              <>
                                <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                                Evaluate
                              </>
                            ) : (
                              <>
                                <Eye className="mr-1.5 h-3.5 w-3.5" />
                                View Form
                              </>
                            )}
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
