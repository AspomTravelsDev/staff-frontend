"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatFileSize } from "./formatters";
import type { GraphicUploadJob } from "./use-graphics-upload-queue";

interface UploadQueueTrayProps {
  jobs: GraphicUploadJob[];
  onRetryJob: (id: string) => void;
  onRetryAllFailed: () => void;
  onClearCompleted: () => void;
  onDismissAll: () => void;
}

export function UploadQueueTray({
  jobs,
  onRetryJob,
  onRetryAllFailed,
  onClearCompleted,
  onDismissAll,
}: UploadQueueTrayProps) {
  const [collapsed, setCollapsed] = React.useState(false);

  if (jobs.length === 0) return null;

  const activeJobs = jobs.filter(
    (j) =>
      j.status === "queued" ||
      j.status === "optimizing" ||
      j.status === "uploading"
  );
  const doneCount = jobs.filter((j) => j.status === "done").length;
  const errorCount = jobs.filter((j) => j.status === "error").length;
  const totalSavedBytes = jobs.reduce((sum, j) => sum + j.savedBytes, 0);
  const isBusy = activeJobs.length > 0;

  let headerTitle = "";
  if (isBusy) {
    headerTitle = `Uploading ${Math.min(doneCount + 1, jobs.length)} of ${jobs.length}…`;
  } else if (errorCount > 0) {
    headerTitle = `${errorCount} upload${errorCount === 1 ? "" : "s"} failed`;
  } else {
    headerTitle = `${doneCount} upload${doneCount === 1 ? "" : "s"} complete`;
  }

  return (
    <aside
      aria-label="Upload queue"
      className="fixed bottom-4 right-4 z-50 w-80 sm:w-96 overflow-hidden rounded-xl border bg-card shadow-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {isBusy ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
          ) : errorCount > 0 ? (
            <AlertCircle className="size-4 shrink-0 text-destructive" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
          <span className="truncate text-xs font-semibold text-foreground">
            {headerTitle}
          </span>
          {totalSavedBytes > 0 && (
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
              Saved {formatFileSize(totalSavedBytes)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expand upload queue" : "Collapse upload queue"}
          >
            {collapsed ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </Button>
          {!isBusy && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onDismissAll}
              aria-label="Dismiss upload queue"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="max-h-64 divide-y overflow-y-auto">
            {jobs.map((job) => {
              const statusText =
                job.status === "queued"
                  ? "Queued"
                  : job.status === "optimizing"
                    ? "Optimizing…"
                    : job.status === "uploading"
                      ? `Uploading ${job.progress}%`
                      : job.status === "done"
                        ? "Done"
                        : job.error || "Failed";

              return (
                <div key={job.id} className="space-y-1.5 px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {job.status === "queued" && (
                        <Clock className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                      {(job.status === "optimizing" ||
                        job.status === "uploading") && (
                        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                      )}
                      {job.status === "done" && (
                        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {job.status === "error" && (
                        <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                      )}
                      <span className="truncate text-xs font-medium text-foreground">
                        {job.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "text-[11px] tabular-nums",
                          job.status === "error"
                            ? "text-destructive"
                            : "text-muted-foreground"
                        )}
                      >
                        {job.status === "error" ? "Failed" : statusText}
                      </span>
                      {job.status === "error" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onRetryJob(job.id)}
                          className="h-6 px-2 text-[11px]"
                        >
                          <RotateCcw className="size-3" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>

                  {job.status === "error" && job.error && (
                    <p className="text-[11px] text-destructive leading-snug">
                      {job.error}
                    </p>
                  )}

                  {(job.status === "optimizing" ||
                    job.status === "uploading") && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all duration-150"
                        style={{
                          width: `${job.status === "optimizing" ? 15 : Math.max(5, job.progress)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {(errorCount > 0 || doneCount > 0) && (
            <div className="flex items-center justify-between gap-2 border-t bg-muted/20 px-3.5 py-2">
              <div>
                {errorCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetryAllFailed}
                    className="h-7 text-xs"
                  >
                    <RotateCcw className="size-3" />
                    Retry failed ({errorCount})
                  </Button>
                )}
              </div>
              {doneCount > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onClearCompleted}
                  className="h-7 text-xs text-muted-foreground"
                >
                  Clear completed
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
