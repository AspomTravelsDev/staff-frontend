import { format } from "date-fns";
import { CalendarClock, Check, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from "@/components/ui/timeline";
import type { ProbationRecord, UserProbationSummary } from "@/lib/api/probation";

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : format(parsed, "d MMM yyyy");
}

function StatusBadge({ status }: { status: UserProbationSummary["confirmation_status"] }) {
  if (status === "confirmed") {
    return (
      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
        Confirmed
      </Badge>
    );
  }
  if (status === "extended") {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
      >
        Extended
      </Badge>
    );
  }
  return <Badge variant="outline">On Probation</Badge>;
}

function getTimelineActiveStep(
  records: ProbationRecord[],
  confirmationStatus: UserProbationSummary["confirmation_status"],
): number {
  if (records.length === 0) return 1;
  if (
    confirmationStatus === "confirmed" ||
    records.every((rec) => rec.status === "passed")
  ) {
    return records.length + 1;
  }
  const firstPendingIdx = records.findIndex((rec) => rec.status !== "passed");
  return firstPendingIdx === -1 ? records.length + 1 : firstPendingIdx + 1;
}

interface ProbationCardProps {
  probation: UserProbationSummary | null;
}

export function ProbationCard({ probation }: ProbationCardProps) {
  if (!probation) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div className="space-y-1">
            <CardTitle>Probation &amp; Confirmation</CardTitle>
            <CardDescription>Employment confirmation milestones</CardDescription>
          </div>
          <ShieldCheck className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Probation tracking details are currently unavailable.
          </p>
        </CardContent>
      </Card>
    );
  }

  const activeCustom = probation.custom_records.filter((r) => r.is_open);
  const activeStep = getTimelineActiveStep(
    probation.standard_records,
    probation.confirmation_status,
  );

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle>Probation &amp; Confirmation</CardTitle>
          <CardDescription>
            {probation.confirmation_status === "confirmed" && probation.confirmed_at
              ? `Confirmed on ${formatDate(probation.confirmed_at)}`
              : probation.date_joined
                ? `Joined ${formatDate(probation.date_joined)}`
                : "6-month confirmation milestone"}
          </CardDescription>
        </div>
        <StatusBadge status={probation.confirmation_status} />
      </CardHeader>

      <CardContent className="space-y-4">
        {activeCustom.map((custom) => (
          <Alert
            key={custom.id}
            className="border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <CalendarClock className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-sm font-semibold">
              Active Custom Probation: {custom.title}
            </AlertTitle>
            <AlertDescription className="mt-1 space-y-1 text-xs">
              <p>
                {formatDate(custom.start_date)} – {formatDate(custom.end_date)}
                {custom.days_remaining !== null
                  ? custom.days_remaining < 0
                    ? ` (Overdue by ${Math.abs(custom.days_remaining)}d)`
                    : custom.days_remaining === 0
                      ? " (Ends today)"
                      : ` (${custom.days_remaining}d remaining)`
                  : ""}
              </p>
              {custom.reason && <p className="opacity-90">{custom.reason}</p>}
            </AlertDescription>
          </Alert>
        ))}

        {probation.standard_records.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Standard Milestones
            </p>
            <Timeline value={activeStep} className="pl-2">
              {probation.standard_records.map((rec, idx) => {
                const step = idx + 1;
                const isCompleted = rec.status === "passed";
                const isCurrent = step === activeStep && !isCompleted;

                return (
                  <TimelineItem key={rec.id} step={step} className="not-last:pb-5">
                    <TimelineIndicator>
                      {isCompleted && <Check className="size-3.5" />}
                    </TimelineIndicator>
                    {idx < probation.standard_records.length - 1 && (
                      <TimelineSeparator />
                    )}
                    <TimelineHeader>
                      <TimelineDate>
                        {rec.status === "passed" && rec.reviewed_at
                          ? `Completed ${formatDate(rec.reviewed_at)}`
                          : `Due ${formatDate(rec.end_date)}`}
                      </TimelineDate>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TimelineTitle>{rec.title}</TimelineTitle>
                        {isCompleted ? (
                          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                            Passed
                          </Badge>
                        ) : rec.status === "failed" ? (
                          <Badge variant="destructive">Failed</Badge>
                        ) : isCurrent ? (
                          <Badge>Current</Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            Incoming
                          </Badge>
                        )}
                      </div>
                    </TimelineHeader>
                    {rec.outcome_notes && (
                      <TimelineContent className="text-xs">
                        {rec.outcome_notes}
                      </TimelineContent>
                    )}
                  </TimelineItem>
                );
              })}
            </Timeline>
          </div>
        )}

        {probation.history.length > 0 && (
          <details className="rounded-md border p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-muted-foreground hover:text-foreground">
              Recent Probation History ({probation.history.length})
            </summary>
            <ul className="mt-2.5 space-y-2 border-l pl-3">
              {probation.history.slice(0, 6).map((item) => (
                <li key={item.id} className="space-y-0.5">
                  <p className="font-medium text-foreground">{item.summary}</p>
                  <p className="text-muted-foreground">
                    {formatDate(item.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
