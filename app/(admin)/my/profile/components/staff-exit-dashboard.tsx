"use client";

import Link from "next/link";
import { format } from "date-fns";
import { AlertTriangle, CheckCircle2, Clock, Laptop, Mail, XCircle } from "lucide-react";
import type { ExitCase } from "@/lib/api/exit-cases";
import { ExitClearanceDownloadButton } from "@/lib/pdf/exit-clearance-pdf";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExitInterviewForm } from "./exit-interview-form";

function StatusBadge({ status }: { status: string }) {
  if (status === "cleared" || status === "completed") {
    return (
      <Badge className="bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300">
        <CheckCircle2 className="mr-1 h-3 w-3" />
        {status === "completed" ? "Completed" : "Cleared"}
      </Badge>
    );
  }
  if (status === "declined") {
    return (
      <Badge variant="destructive">
        <XCircle className="mr-1 h-3 w-3" />
        Declined
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <Clock className="mr-1 h-3 w-3" />
      Pending
    </Badge>
  );
}

export function StaffExitDashboard({ exitCase }: { exitCase: ExitCase }) {
  const gadgets = exitCase.assigned_gadgets || [];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Exit &amp; Clearance Tracker</CardTitle>
              <StatusBadge status={exitCase.status} />
              {exitCase.blacklisted_for_no_notice && (
                <Badge variant="destructive">Immediate / No-Notice (Blacklisted)</Badge>
              )}
            </div>
            <CardDescription className="mt-1">
              Exit Date: <strong>{format(new Date(exitCase.exit_date), "dd MMM yyyy")}</strong> · Notice:{" "}
              <strong className="capitalize">{String(exitCase.notice_type || "—").replace(/_/g, " ")}</strong>
            </CardDescription>
          </div>
          {exitCase.status === "completed" && <ExitClearanceDownloadButton exitCase={exitCase} variant="default" />}
        </CardHeader>
        <CardContent className="space-y-4">
          {exitCase.clearance_emailed_to && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              <Mail className="h-4 w-4 shrink-0" />
              <span>
                Your signed Exit Clearance copy was emailed to <strong>{exitCase.clearance_emailed_to}</strong>.
              </span>
            </div>
          )}

          {exitCase.blacklisted_for_no_notice && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This exit was submitted without the required notice period (unpaid &amp; blacklisted). Please complete gadget handover and clearance today.
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Employee's Department", status: exitCase.department_status, note: exitCase.department_notes },
              { label: "ICT Clearance", status: exitCase.ict_status, note: exitCase.ict_equipment_comments },
              { label: "Finance Clearance", status: exitCase.finance_status, note: exitCase.finance_notes },
              { label: "HR / Admin Final", status: exitCase.hr_status, note: exitCase.hr_final_comment },
            ].map((stage) => (
              <div key={stage.label} className="rounded-lg border p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">{stage.label}</span>
                  <StatusBadge status={stage.status} />
                </div>
                {stage.note && <p className="text-xs text-muted-foreground line-clamp-2">{stage.note}</p>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="clearance">
        <TabsList>
          <TabsTrigger value="clearance">Gadgets &amp; Handover</TabsTrigger>
          <TabsTrigger value="interview">Exit Interview</TabsTrigger>
        </TabsList>

        <TabsContent value="clearance" className="mt-4">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Assigned Gadgets for Early Return</CardTitle>
                <CardDescription>
                  All gadgets assigned to your custody must be handed over early before your exit date.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/my/inventory">
                  <Laptop className="mr-2 h-4 w-4" />
                  Open My Inventory
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {gadgets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No company gadgets are currently assigned to you.</p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {gadgets.map((g) => (
                    <div key={`${g.inventory_item_id}-${g.assignment_id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div>
                        <div className="font-medium">{g.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {[g.category, g.asset_tag, g.serial_number].filter(Boolean).join(" · ") || "Asset"}
                        </div>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {g.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="interview" className="mt-4">
          <ExitInterviewForm exitCase={exitCase} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
