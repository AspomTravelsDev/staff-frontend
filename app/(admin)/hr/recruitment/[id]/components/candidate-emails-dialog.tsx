"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Edit3, Loader2, Lock, Mail, SkipForward, Sparkles } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  getRecruitmentEmails,
  saveRecruitmentEmailDraft,
  sendRecruitmentEmail,
  skipRecruitmentEmail,
} from "@/lib/api/recruitment-email";
import {
  emailFieldsComplete,
  hasUnresolvedPlaceholders,
  previewRecruitmentEmail,
  visibleEmailFields,
} from "@/lib/recruitment/email-template";
import { useConfirmDiscard } from "../../components/confirm-discard-dialog";
import type {
  RecruitmentEmailInput,
  RecruitmentEmailRecord,
  RecruitmentEmails,
} from "@/lib/types/recruitment-email";

const FIELD_MEMORY_PREFIX = "recruitment_email_fields_v1:";

function readRememberedFields(template: string): RecruitmentEmailInput["fields"] | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(`${FIELD_MEMORY_PREFIX}${template}`);
    return raw ? (JSON.parse(raw) as RecruitmentEmailInput["fields"]) : null;
  } catch {
    return null;
  }
}

function rememberFields(template: string, fields: RecruitmentEmailInput["fields"]) {
  try {
    if (typeof sessionStorage === "undefined") return;
    const cleaned = Object.fromEntries(
      Object.entries(fields).filter(([, v]) => v !== null && String(v).trim() !== ""),
    );
    if (Object.keys(cleaned).length) {
      sessionStorage.setItem(`${FIELD_MEMORY_PREFIX}${template}`, JSON.stringify(cleaned));
    }
  } catch {
    // Ignore storage unavailability
  }
}

function normalizeFields(fields: RecruitmentEmailInput["fields"] | undefined): string {
  const entries = Object.entries(fields ?? {})
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "")
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
}

export function CandidateEmailsDialog({
  candidateId,
  name,
  onClose,
  onChanged,
}: {
  candidateId: string;
  name: string;
  onClose: () => void;
  onChanged?: (status: RecruitmentEmailRecord["status"]) => void;
}) {
  const uid = useId();
  const [data, setData] = useState<RecruitmentEmails | null>(null);
  const [activeTab, setActiveTab] = useState<"compose" | "history">("compose");
  const [fields, setFields] = useState<RecruitmentEmailInput["fields"]>({});
  const [prefilledFromLast, setPrefilledFromLast] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [customSubject, setCustomSubject] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<"save" | "send" | "skip" | null>(null);
  const [notice, setNotice] = useState("");
  const [needsReload, setNeedsReload] = useState(false);
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  const inFlight = useRef(false);
  const changed = useRef(onChanged);
  changed.current = onChanged;

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setFields({});
    setPrefilledFromLast(false);
    setCustomMode(false);
    setCustomSubject("");
    setCustomBody("");
    setError("");
    setNotice("");
    setNeedsReload(false);
    setActiveTab("compose");

    getRecruitmentEmails(candidateId)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setActiveTab(result.draft ? "compose" : "history");
        const saved = result.draft?.fields ?? {};
        const hasSaved = Object.values(saved).some((v) => v !== null && String(v).trim() !== "");
        if (!hasSaved && result.draft?.template && result.draft.field_definitions.length > 0) {
          const remembered = readRememberedFields(result.draft.template);
          if (remembered) {
            setFields(remembered);
            setPrefilledFromLast(true);
            return;
          }
        }
        setFields(saved);
        setPrefilledFromLast(false);
      })
      .catch(() => {
        if (!cancelled) setError("Emails could not be loaded. Close and reopen to retry.");
      });
    return () => {
      cancelled = true;
    };
  }, [candidateId]);

  const draft = data?.draft;
  const fieldsDirty =
    !!draft &&
    !prefilledFromLast &&
    normalizeFields(fields) !== normalizeFields(draft.fields);
  const customDirty =
    customMode && (customSubject.trim() !== "" || customBody.trim() !== "");
  const dirty = fieldsDirty || customDirty;

  const complete = !!draft && emailFieldsComplete(draft.field_definitions, fields);
  const renderedBody = draft
    ? previewRecruitmentEmail(draft.body_template, draft.field_definitions, fields)
    : "";

  const customEmpty = customMode && (!customSubject.trim() || !customBody.trim());
  const customPlaceholders =
    customMode &&
    !customEmpty &&
    hasUnresolvedPlaceholders(`${customSubject}\n${customBody}`);
  const customInvalid = customEmpty || customPlaceholders;

  const missingFieldLabels = draft
    ? visibleEmailFields(draft.field_definitions, fields)
        .filter((f) => f.required !== false && (fields[f.key] === undefined || fields[f.key] === null || String(fields[f.key]).trim() === ""))
        .map((f) => f.label)
    : [];

  const { confirmDiscard, discardDialog } = useConfirmDiscard();

  async function toggleCustomMode() {
    if (!draft) return;
    if (customMode) {
      if (
        customDirty &&
        !(await confirmDiscard(
          "Switch back to the template? Your custom wording edits will be discarded.",
        ))
      ) {
        return;
      }
      setCustomMode(false);
      setCustomSubject("");
      setCustomBody("");
      return;
    }
    setCustomSubject(draft.subject);
    setCustomBody(renderedBody);
    setCustomMode(true);
  }

  async function perform(action: "save" | "send" | "skip", closeAfter = false) {
    if (
      !data?.draft ||
      inFlight.current ||
      needsReload ||
      (action === "send" && (!complete || !data.recipient || customInvalid))
    ) {
      return;
    }
    inFlight.current = true;
    setBusyAction(action);
    setError("");
    setNotice("");
    try {
      const input: RecruitmentEmailInput = {
        event_id: data.draft.event_id,
        revision: data.revision,
        draft_revision: data.draft.draft_revision,
        fields,
        ...(customMode && action === "send"
          ? { custom_subject: customSubject.trim(), custom_body: customBody.trim() }
          : {}),
      };
      const result = await (
        action === "send"
          ? sendRecruitmentEmail
          : action === "skip"
            ? skipRecruitmentEmail
            : saveRecruitmentEmailDraft
      )(candidateId, input);

      if (!result.success) {
        setError(result.error);
        if (action === "send") {
          try {
            const fresh = await getRecruitmentEmails(candidateId);
            setData(fresh);
            const saved = fresh.history.find((email) => email.event_id === input.event_id);
            if (fresh.draft && fresh.draft.draft_revision !== input.draft_revision) {
              if (
                saved?.status === "failed" &&
                Object.entries(input.fields).every(
                  ([key, value]) => String(saved.template_fields[key] ?? "") === String(value ?? ""),
                )
              ) {
                setFields(fresh.draft.fields);
              } else {
                setNeedsReload(true);
              }
            }
            changed.current?.(saved?.status ?? "draft");
          } catch {
            // Keep original API error message visible
          }
        }
        if (result.code === "409" || result.code === "HTTP_409") setNeedsReload(true);
        return;
      }

      if (action === "send" && data.draft.template) {
        rememberFields(data.draft.template, fields);
      }

      const record = result.data;
      setData({
        ...data,
        draft:
          action === "save"
            ? {
                ...data.draft,
                id: record.id,
                fields: record.template_fields,
                draft_revision: record.draft_revision,
              }
            : null,
        history: [record, ...data.history.filter((email) => email.id !== record.id)],
      });
      if (action === "save") {
        setFields(record.template_fields);
        setPrefilledFromLast(false);
      } else {
        setCustomMode(false);
        setCustomSubject("");
        setCustomBody("");
      }
      changed.current?.(record.status);
      setNotice(
        action === "send"
          ? "Email sent successfully."
          : action === "skip"
            ? "Email skipped. You can continue the recruitment process."
            : "Draft saved.",
      );
      if (closeAfter) onClose();
    } catch {
      if (action === "send") setNeedsReload(true);
      setError(
        action === "send"
          ? "Sending could not be confirmed. Reload to check the status before retrying."
          : action === "skip"
            ? "Could not skip this email. Please retry."
            : "Your changes could not be saved. Please retry before closing.",
      );
    } finally {
      inFlight.current = false;
      setBusyAction(null);
    }
  }

  async function close() {
    if (inFlight.current) return;
    if (
      dirty &&
      !(await confirmDiscard(
        "Discard unsaved email edits? Any previously saved draft remains available.",
      ))
    ) {
      return;
    }
    onClose();
  }

  async function reload() {
    setError("");
    try {
      const fresh = await getRecruitmentEmails(candidateId);
      setData(fresh);
      setFields(fresh.draft?.fields ?? {});
      setPrefilledFromLast(false);
      setCustomMode(false);
      setCustomSubject("");
      setCustomBody("");
      setNeedsReload(false);
      setActiveTab(fresh.draft ? "compose" : "history");
    } catch {
      setError("Could not reload email state. Please try again.");
    }
  }

  const busy = busyAction !== null;
  const visibleFields = draft ? visibleEmailFields(draft.field_definitions, fields) : [];
  const customErrorId = `${uid}-custom-error`;

  return (
    <Dialog open onOpenChange={(open) => !open && void close()}>
      <DialogContent className="flex max-h-[90dvh] max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-4 text-primary" aria-hidden="true" />
            <span>Candidate Emails · {name}</span>
          </DialogTitle>
          <DialogDescription>
            Stage emails are optional—send, save a draft, or skip at any time.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {!data && !error && (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              Loading candidate emails…
            </p>
          )}

          {data && (
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "compose" | "history")}
              className="space-y-4"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="compose">
                  Compose {draft ? "(1 pending)" : ""}
                </TabsTrigger>
                <TabsTrigger value="history">
                  History ({data.history.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="compose" className="space-y-4">
                {!draft ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No email is awaiting review for the current stage. You can review past messages in the{" "}
                    <button
                      type="button"
                      className="font-medium text-primary underline underline-offset-2"
                      onClick={() => setActiveTab("history")}
                    >
                      History
                    </button>{" "}
                    tab.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
                      <div>
                        <span className="text-muted-foreground">To:</span>{" "}
                        {data.recipient || "Add candidate email first"}
                      </div>
                      <div>
                        <span className="text-muted-foreground">CC:</span>{" "}
                        {data.cc || "None"}
                      </div>
                      {data.reply_to && (
                        <div>
                          <span className="text-muted-foreground">Reply to:</span> {data.reply_to}
                        </div>
                      )}
                    </div>

                    {prefilledFromLast && !customMode && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-1.5 text-foreground">
                          <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                          Prefilled with your last details for this stage — adjust if needed.
                        </span>
                        <button
                          type="button"
                          className="shrink-0 font-medium text-muted-foreground hover:text-foreground underline"
                          onClick={() => {
                            setFields({});
                            setPrefilledFromLast(false);
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    )}

                    {visibleFields.length > 0 && (
                      <div className="space-y-3">
                        {customMode ? (
                          <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Using custom wording — template fields are locked. Switch back to &ldquo;Use template&rdquo; to edit structured fields.
                            </span>
                          </div>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {visibleFields.map((field) => {
                              const inputId = `${uid}-${field.key}`;
                              return (
                                <div key={field.key} className="space-y-1">
                                  <Label htmlFor={inputId}>
                                    {field.label}
                                    {field.required ? " *" : ""}
                                  </Label>
                                  {field.type === "select" ? (
                                    <Select
                                      value={String(fields[field.key] ?? "")}
                                      onValueChange={(value) => {
                                        setPrefilledFromLast(false);
                                        setFields((prev) => ({ ...prev, [field.key]: value }));
                                      }}
                                    >
                                      <SelectTrigger id={inputId}>
                                        <SelectValue placeholder="Choose…" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {Object.entries(field.options ?? {}).map(([val, label]) => (
                                          <SelectItem key={val} value={val}>
                                            {label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  ) : field.type === "textarea" ? (
                                    <Textarea
                                      id={inputId}
                                      rows={2}
                                      required={field.required}
                                      value={String(fields[field.key] ?? "")}
                                      onChange={(e) => {
                                        setPrefilledFromLast(false);
                                        setFields((prev) => ({
                                          ...prev,
                                          [field.key]: e.target.value,
                                        }));
                                      }}
                                    />
                                  ) : (
                                    <Input
                                      id={inputId}
                                      type={field.type}
                                      required={field.required}
                                      value={String(fields[field.key] ?? "")}
                                      onChange={(e) => {
                                        setPrefilledFromLast(false);
                                        setFields((prev) => ({
                                          ...prev,
                                          [field.key]: e.target.value,
                                        }));
                                      }}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {customMode ? "Custom email wording" : "Email preview"}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          aria-pressed={customMode}
                          onClick={() => void toggleCustomMode()}
                        >
                          <Edit3 className="size-3" aria-hidden="true" />
                          {customMode ? "Use template" : "Customize wording"}
                        </Button>
                      </div>

                      {customMode ? (
                        <div className="space-y-2.5 rounded-md border bg-muted/20 p-3">
                          <div className="space-y-1">
                            <Label htmlFor={`${uid}-custom-subject`} className="text-xs">
                              Subject
                            </Label>
                            <Input
                              id={`${uid}-custom-subject`}
                              value={customSubject}
                              aria-invalid={customInvalid}
                              aria-describedby={customInvalid ? customErrorId : undefined}
                              onChange={(e) => setCustomSubject(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`${uid}-custom-body`} className="text-xs">
                              Body
                            </Label>
                            <Textarea
                              id={`${uid}-custom-body`}
                              rows={8}
                              value={customBody}
                              aria-invalid={customInvalid}
                              aria-describedby={customInvalid ? customErrorId : undefined}
                              onChange={(e) => setCustomBody(e.target.value)}
                            />
                          </div>
                          {customEmpty && (
                            <p id={customErrorId} className="text-xs text-destructive" role="alert">
                              Subject and body are both required.
                            </p>
                          )}
                          {customPlaceholders && (
                            <p id={customErrorId} className="text-xs text-destructive" role="alert">
                              Replace all remaining placeholders (e.g. {"{{...}}"} or […]) before sending.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-md border bg-muted/20 p-3 text-sm whitespace-pre-wrap">
                          <p className="font-medium mb-2">{draft.subject}</p>
                          <p>{renderedBody}</p>
                        </div>
                      )}
                    </div>

                    {data.signature_html && (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                          HR signature preview
                        </summary>
                        <iframe
                          title="HR email signature preview"
                          sandbox=""
                          referrerPolicy="no-referrer"
                          className="mt-2 h-40 w-full rounded-md border bg-white"
                          srcDoc={`<!doctype html><html><body style="margin:0;padding:8px;background:#fff;color:#111;font-family:system-ui,sans-serif;font-size:13px;">${data.signature_html}</body></html>`}
                        />
                      </details>
                    )}

                    {!customMode && missingFieldLabels.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Required before sending:{" "}
                        <span className="font-medium text-foreground">
                          {missingFieldLabels.join(", ")}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="history" className="space-y-2">
                {data.history.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No recruitment emails have been sent or skipped for this applicant yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.history.map((item) => (
                      <div key={item.id} className="rounded-md border p-3 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-sm">{item.subject}</span>
                          <Badge
                            variant={item.status === "failed" ? "destructive" : "secondary"}
                          >
                            {item.status}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground">
                          {item.sent_at
                            ? `Sent ${new Date(item.sent_at).toLocaleString()}`
                            : item.skipped_at
                              ? `Skipped ${new Date(item.skipped_at).toLocaleString()}`
                              : "Saved draft"}
                          {item.sender?.name ? ` · ${item.sender.name}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 space-y-2 border-t bg-muted/20 px-6 py-3">
          <div aria-live="polite" role="status" className="min-h-0">
            {notice && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {notice}
              </p>
            )}
          </div>
          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <span>{error}</span>
              {needsReload && (
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => void reload()}>
                  Reload
                </Button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {draft && activeTab === "compose" && (
                <>
                  <Button
                    type="button"
                    disabled={busy || !complete || !data?.recipient || needsReload || customInvalid}
                    onClick={() => void perform("send")}
                  >
                    {busyAction === "send" && <Loader2 className="animate-spin" />}
                    {busyAction === "send" ? "Sending…" : "Send email"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || needsReload || customMode}
                    title={customMode ? "Custom wording is sent directly; switch to template to save a structured draft." : undefined}
                    onClick={() => void perform("save")}
                  >
                    {busyAction === "save" && <Loader2 className="animate-spin" />}
                    {busyAction === "save" ? "Saving…" : "Save draft"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-muted-foreground hover:text-foreground"
                    disabled={busy || needsReload}
                    onClick={() => setSkipConfirmOpen(true)}
                  >
                    {busyAction === "skip" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <SkipForward className="size-3.5" aria-hidden="true" />
                    )}
                    {busyAction === "skip" ? "Skipping…" : "Skip email"}
                  </Button>
                </>
              )}
            </div>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void close()}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>

      <AlertDialog open={skipConfirmOpen} onOpenChange={setSkipConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Skip stage email for {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              No email will be sent for this stage, and the pending notification will be cleared. You can still advance the candidate regardless.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setSkipConfirmOpen(false);
                void perform("skip");
              }}
            >
              Skip email
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {discardDialog}
    </Dialog>
  );
}
