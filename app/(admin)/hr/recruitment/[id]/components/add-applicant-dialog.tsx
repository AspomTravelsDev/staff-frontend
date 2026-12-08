"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, UploadCloud, UserPlus, X } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { createManualCandidate, uploadCandidateCv } from "@/lib/api/recruitment";
import { cvFileError } from "@/lib/recruitment/cv-intake";

interface AddApplicantDialogProps {
  roleId: string;
  roleTitle: string;
  trigger?: React.ReactNode;
  disabled?: boolean;
}

export function AddApplicantDialog({
  roleId,
  roleTitle,
  trigger,
  disabled = false,
}: AddApplicantDialogProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState("");

  function resetForm() {
    setName("");
    setEmail("");
    setPhone("");
    setNotes("");
    setCvFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setError("");
    setDuplicateWarning("");
  }

  function handleOpenChange(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (!next) {
      resetForm();
    }
  }

  function handleFileChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const fileErr = cvFileError(file);
    if (fileErr) {
      setError(fileErr);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setCvFile(file);
    setError("");
    setDuplicateWarning("");
  }

  async function submitApplicant(allowDuplicate = false) {
    if (busy || disabled) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      setError("Name and email are required.");
      return;
    }

    setBusy(true);
    setError("");
    setDuplicateWarning("");
    try {
      let result;
      if (cvFile) {
        const body = new FormData();
        body.append("cv_file", cvFile);
        body.append("upload_id", crypto.randomUUID());
        body.append("name", trimmedName);
        body.append("email", trimmedEmail);
        if (phone.trim()) body.append("phone", phone.trim());
        if (notes.trim()) body.append("notes", notes.trim());
        if (allowDuplicate) body.append("allow_duplicate", "1");
        result = await uploadCandidateCv(roleId, body);
      } else {
        result = await createManualCandidate(roleId, {
          name: trimmedName,
          email: trimmedEmail,
          phone: phone.trim() || undefined,
          notes: notes.trim() || undefined,
          allow_duplicate: allowDuplicate,
        });
      }

      if (result.success) {
        toast.success(cvFile ? "Applicant added with CV" : "Applicant added");
        setOpen(false);
        resetForm();
        router.refresh();
        return;
      }

      if (result.errorCode === "CV_DUPLICATE") {
        setDuplicateWarning(
          result.error ?? "An applicant with this email or CV already exists for this role."
        );
        return;
      }

      setError(result.error ?? "Could not add applicant. Please try again.");
    } catch {
      setError("Could not add applicant. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild disabled={disabled}>
        {trigger ?? (
          <Button variant="outline" disabled={disabled}>
            <UserPlus />
            Add applicant
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-lg"
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Add Applicant</DialogTitle>
          <DialogDescription>
            Add an applicant for {roleTitle}. Uploading a CV is optional.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitApplicant(false);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="manual-applicant-name">Name</Label>
            <Input
              id="manual-applicant-name"
              required
              maxLength={255}
              value={name}
              disabled={busy}
              placeholder="Full name"
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-applicant-email">Email</Label>
            <Input
              id="manual-applicant-email"
              type="email"
              required
              maxLength={255}
              value={email}
              disabled={busy}
              placeholder="applicant@example.com"
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
                setDuplicateWarning("");
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-applicant-phone">Phone (optional)</Label>
            <Input
              id="manual-applicant-phone"
              type="tel"
              maxLength={50}
              value={phone}
              disabled={busy}
              placeholder="+234..."
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-applicant-cv">CV attachment (optional)</Label>
            <input
              ref={fileInputRef}
              id="manual-applicant-cv"
              type="file"
              accept=".pdf,.docx,.doc,.txt"
              className="hidden"
              disabled={busy}
              onChange={(event) => handleFileChange(event.target.files)}
            />
            {cvFile ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">{cvFile.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {(cvFile.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={busy}
                  aria-label="Remove CV file"
                  onClick={() => {
                    setCvFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start gap-2 border-dashed text-muted-foreground"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadCloud className="size-4" />
                Attach CV · PDF, Word, or TXT (15 MB max)
              </Button>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-applicant-notes">Notes (optional)</Label>
            <Textarea
              id="manual-applicant-notes"
              rows={3}
              maxLength={5000}
              value={notes}
              disabled={busy}
              placeholder="Source, referral details, or initial notes..."
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {duplicateWarning && (
            <div role="alert" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <p>{duplicateWarning}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void submitApplicant(true)}
              >
                Add anyway
              </Button>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || disabled}>
              {busy ? (
                <>
                  <Loader2 className="animate-spin" />
                  Adding…
                </>
              ) : (
                "Add applicant"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
