"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { attachCandidateCv } from "@/lib/api/recruitment";
import { cvFileError } from "@/lib/recruitment/cv-intake";
import type { RecruitmentCandidate } from "@/lib/types/recruitment";

export function AttachCvDialog({
  candidate,
  roleId,
  open,
  onOpenChange,
  onAttached,
}: {
  candidate: RecruitmentCandidate | null;
  roleId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAttached?: (candidate: RecruitmentCandidate) => void;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState("");

  function handleOpenChange(next: boolean) {
    if (busy) return;
    onOpenChange(next);
    if (!next) {
      setFile(null);
      if (picker.current) picker.current.value = "";
      setError("");
      setDuplicateWarning("");
    }
  }

  function handlePick(files: FileList | null) {
    const picked = files?.[0];
    if (!picked) return;
    const err = cvFileError(picked);
    if (err) {
      setError(err);
      if (picker.current) picker.current.value = "";
      return;
    }
    setFile(picked);
    setError("");
    setDuplicateWarning("");
  }

  async function submit(allowDuplicate = false) {
    if (!candidate || !file || busy) return;
    setBusy(true);
    setError("");
    setDuplicateWarning("");
    try {
      const body = new FormData();
      body.append("cv_file", file);
      if (allowDuplicate) body.append("allow_duplicate", "1");
      const result = await attachCandidateCv(candidate.id, roleId, body);
      if (result.success) {
        toast.success(`CV attached for ${candidate.name}`);
        if (result.data) onAttached?.(result.data);
        handleOpenChange(false);
        router.refresh();
        return;
      }
      if (result.errorCode === "CV_DUPLICATE") {
        setDuplicateWarning(result.error ?? "A matching CV already exists for this role.");
        return;
      }
      setError(result.error ?? "Could not attach CV. Please retry.");
    } catch {
      setError("Could not attach CV. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  if (!candidate) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload CV</DialogTitle>
          <DialogDescription>
            Attach a CV file to {candidate.name}&apos;s applicant record.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(false);
          }}
          className="space-y-4"
        >
          <input
            ref={picker}
            type="file"
            accept=".pdf,.docx,.doc,.txt"
            className="hidden"
            disabled={busy}
            onChange={(e) => handlePick(e.target.files)}
          />
          {file ? (
            <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2.5 text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{file.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={busy}
                aria-label="Remove file"
                onClick={() => {
                  setFile(null);
                  if (picker.current) picker.current.value = "";
                }}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full justify-start gap-2 border-dashed p-4 text-muted-foreground"
              disabled={busy}
              onClick={() => picker.current?.click()}
            >
              <UploadCloud className="size-4" />
              Choose CV · PDF, Word, or TXT (15 MB max)
            </Button>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {duplicateWarning && (
            <div role="alert" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <p>{duplicateWarning}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void submit(true)}
              >
                Attach anyway
              </Button>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !file}>
              {busy ? (
                <>
                  <Loader2 className="animate-spin" />
                  Uploading…
                </>
              ) : (
                "Upload CV"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
