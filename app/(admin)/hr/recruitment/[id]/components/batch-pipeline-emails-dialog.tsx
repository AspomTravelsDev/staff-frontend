"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Loader2,
  Lock,
  Mail,
  Send,
  SkipForward,
  Square,
  XCircle,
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import {
  batchSkipRecruitmentEmails,
  getBatchRecruitmentEmailsPreview,
  sendRecruitmentEmail,
} from "@/lib/api/recruitment-email";
import { runRecruitmentBatch } from "@/lib/recruitment/cv-intake";
import {
  emailFieldsComplete,
  hasUnresolvedPlaceholders,
  previewRecruitmentEmail,
  visibleEmailFields,
} from "@/lib/recruitment/email-template";
import { useConfirmDiscard } from "../../components/confirm-discard-dialog";
import type {
  BatchPipelineEmailGroup,
  BatchPipelineEmailPreview,
} from "@/lib/types/recruitment-email";

type GroupDraftState = {
  fields: Record<string, string | number | null>;
  customMode: boolean;
  customPreview: boolean;
  customSubject: string;
  customBody: string;
};

export function BatchPipelineEmailsDialog({
  roleId,
  roleTitle,
  candidateIds,
  onClose,
  onCompleted,
}: {
  roleId: string;
  roleTitle: string;
  candidateIds: string[];
  onClose: () => void;
  onCompleted: (updates: Record<string, "sent" | "skipped">) => void;
}) {
  const uid = useId();
  const candidateIdsKey = candidateIds.join(",");
  const [data, setData] = useState<BatchPipelineEmailPreview | null>(null);
  const [step, setStep] = useState<"compose" | "confirm">("compose");
  const [activeGroupKey, setActiveGroupKey] = useState<string>("");
  const [groupStates, setGroupStates] = useState<Record<string, GroupDraftState>>({});
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const [statuses, setStatuses] = useState<
    Record<string, "sending" | "sent" | "failed" | "skipped">
  >({});
  const [errorsByCandidate, setErrorsByCandidate] = useState<Record<string, string>>({});
  const [previewIdx, setPreviewIdx] = useState(0);
  const [busyAction, setBusyAction] = useState<"send" | "skip" | null>(null);
  const [progress, setProgress] = useState("");
  const [loadError, setLoadError] = useState("");
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const lock = useRef(false);
  const stopRef = useRef(false);
  const { confirmDiscard, discardDialog } = useConfirmDiscard();

  useEffect(() => {
    let cancelled = false;
    setLoadError("");
    const ids = candidateIdsKey ? candidateIdsKey.split(",") : [];
    getBatchRecruitmentEmailsPreview(roleId, ids)
      .then((preview) => {
        if (cancelled) return;
        setData(preview);
        if (preview.groups.length > 0) {
          setActiveGroupKey(preview.groups[0].template);
          const initial: Record<string, GroupDraftState> = {};
          for (const g of preview.groups) {
            const firstSaved = g.candidates.find(
              (c) => Object.keys(c.saved_fields || {}).length > 0,
            );
            initial[g.template] = {
              fields: { ...(firstSaved?.saved_fields ?? {}) },
              customMode: false,
              customPreview: false,
              customSubject: "",
              customBody: "",
            };
          }
          setGroupStates(initial);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load pending emails.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [roleId, candidateIdsKey]);

  const activeGroup: BatchPipelineEmailGroup | undefined = useMemo(
    () => data?.groups.find((g) => g.template === activeGroupKey) ?? data?.groups[0],
    [data, activeGroupKey],
  );

  const activeState: GroupDraftState = groupStates[activeGroup?.template ?? ""] ?? {
    fields: {},
    customMode: false,
    customPreview: false,
    customSubject: "",
    customBody: "",
  };

  const activeCandidates = useMemo(
    () =>
      (activeGroup?.candidates ?? []).filter(
        (c) =>
          !excludedIds.has(c.candidate_id) &&
          statuses[c.candidate_id] !== "sent" &&
          statuses[c.candidate_id] !== "skipped",
      ),
    [activeGroup, excludedIds, statuses],
  );

  const sendableCandidates = useMemo(
    () => activeCandidates.filter((c) => c.valid_email),
    [activeCandidates],
  );

  const failedCandidates = useMemo(
    () =>
      (activeGroup?.candidates ?? []).filter(
        (c) =>
          !excludedIds.has(c.candidate_id) &&
          statuses[c.candidate_id] === "failed" &&
          c.valid_email,
      ),
    [activeGroup, excludedIds, statuses],
  );

  const fieldsValid = useMemo(() => {
    if (!activeGroup) return false;
    return emailFieldsComplete(activeGroup.field_definitions, activeState.fields);
  }, [activeGroup, activeState.fields]);

  const customEmpty =
    activeState.customMode &&
    (!activeState.customSubject.trim() || !activeState.customBody.trim());
  const customPlaceholders =
    activeState.customMode &&
    !customEmpty &&
    hasUnresolvedPlaceholders(
      `${activeState.customSubject}\n${activeState.customBody}`,
      true,
    );
  const customInvalid = customEmpty || customPlaceholders;

  const missingFieldLabels = useMemo(() => {
    if (!activeGroup || activeState.customMode) return [];
    return visibleEmailFields(activeGroup.field_definitions, activeState.fields)
      .filter(
        (f) =>
          f.required !== false &&
          (activeState.fields[f.key] === undefined ||
            activeState.fields[f.key] === null ||
            String(activeState.fields[f.key]).trim() === ""),
      )
      .map((f) => f.label);
  }, [activeGroup, activeState.customMode, activeState.fields]);

  const dirty = useMemo(() => {
    if (excludedIds.size > 0) return true;
    return Object.values(groupStates).some(
      (s) =>
        s.customMode ||
        Object.values(s.fields).some((v) => v !== null && String(v).trim() !== ""),
    );
  }, [excludedIds.size, groupStates]);

  const previewList = activeGroup?.candidates ?? [];
  const safePreviewIdx = Math.min(previewIdx, Math.max(0, previewList.length - 1));
  const previewCandidate = previewList[safePreviewIdx];

  const previewContent = useMemo(() => {
    if (!activeGroup || !previewCandidate) return { subject: "", body: "" };
    if (activeState.customMode) {
      const replace = (text: string) =>
        text
          .replace(/\{\{applicant_name\}\}/g, previewCandidate.name)
          .replace(/\{\{role_title\}\}/g, roleTitle);
      return {
        subject: replace(activeState.customSubject),
        body: replace(activeState.customBody),
      };
    }
    return {
      subject: previewRecruitmentEmail(
        activeGroup.subject_template,
        activeGroup.field_definitions,
        activeState.fields,
        { applicantName: previewCandidate.name, roleTitle },
      ),
      body: previewRecruitmentEmail(
        activeGroup.body_template,
        activeGroup.field_definitions,
        activeState.fields,
        { applicantName: previewCandidate.name, roleTitle },
      ),
    };
  }, [activeGroup, activeState, previewCandidate, roleTitle]);

  function updateGroupState(templateKey: string, patch: Partial<GroupDraftState>) {
    setGroupStates((prev) => ({
      ...prev,
      [templateKey]: { ...(prev[templateKey] ?? activeState), ...patch },
    }));
  }

  async function toggleCustomWording() {
    if (!activeGroup) return;
    if (activeState.customMode) {
      if (
        (activeState.customSubject.trim() !== "" || activeState.customBody.trim() !== "") &&
        !(await confirmDiscard(
          "Switch back to the template? Your custom wording edits will be discarded.",
        ))
      ) {
        return;
      }
      updateGroupState(activeGroup.template, {
        customMode: false,
        customPreview: false,
        customSubject: "",
        customBody: "",
      });
      return;
    }
    const sampleSubject = previewRecruitmentEmail(
      activeGroup.subject_template,
      activeGroup.field_definitions,
      activeState.fields,
      { applicantName: "{{applicant_name}}", roleTitle: "{{role_title}}" },
    );
    const sampleBody = previewRecruitmentEmail(
      activeGroup.body_template,
      activeGroup.field_definitions,
      activeState.fields,
      { applicantName: "{{applicant_name}}", roleTitle: "{{role_title}}" },
    );
    updateGroupState(activeGroup.template, {
      customMode: true,
      customPreview: false,
      customSubject: sampleSubject,
      customBody: sampleBody,
    });
  }

  async function sendGroup(onlyFailed = false) {
    if (!activeGroup || lock.current || !fieldsValid || customInvalid) return;
    const targets = onlyFailed ? failedCandidates : sendableCandidates;
    if (!targets.length) return;

    lock.current = true;
    stopRef.current = false;
    setStopping(false);
    setBusyAction("send");
    let done = 0;
    let failed = 0;
    let stopped = 0;
    const completedUpdates: Record<string, "sent" | "skipped"> = {};

    setProgress(`Sending 0 of ${targets.length} emails…`);
    try {
      await runRecruitmentBatch(
        targets,
        async (candidate) => {
          if (stopRef.current) {
            stopped++;
            return;
          }
          setStatuses((prev) => ({ ...prev, [candidate.candidate_id]: "sending" }));
          try {
            const res = await sendRecruitmentEmail(candidate.candidate_id, {
              event_id: candidate.event_id,
              revision: candidate.revision,
              draft_revision: candidate.draft_revision,
              fields: activeState.fields,
              ...(activeState.customMode
                ? {
                    custom_subject: activeState.customSubject.trim(),
                    custom_body: activeState.customBody.trim(),
                  }
                : {}),
            });
            done++;
            if (res.success) {
              setStatuses((prev) => ({ ...prev, [candidate.candidate_id]: "sent" }));
              setErrorsByCandidate((prev) => {
                const next = { ...prev };
                delete next[candidate.candidate_id];
                return next;
              });
              completedUpdates[candidate.candidate_id] = "sent";
            } else {
              failed++;
              setStatuses((prev) => ({ ...prev, [candidate.candidate_id]: "failed" }));
              setErrorsByCandidate((prev) => ({
                ...prev,
                [candidate.candidate_id]: res.error || "Send failed",
              }));
            }
          } catch (err) {
            done++;
            failed++;
            setStatuses((prev) => ({ ...prev, [candidate.candidate_id]: "failed" }));
            setErrorsByCandidate((prev) => ({
              ...prev,
              [candidate.candidate_id]:
                err instanceof Error ? err.message : "Network error while sending.",
            }));
          }
          setProgress(`Processed ${done} of ${targets.length} emails…`);
        },
        3,
      );

      if (Object.keys(completedUpdates).length > 0) {
        onCompleted(completedUpdates);
      }

      if (stopped > 0) {
        toast.info(
          `Stopped: ${Object.keys(completedUpdates).length} sent, ${stopped} cancelled.`,
        );
        setStep("compose");
      } else if (failed === 0) {
        toast.success(`Sent ${done} email${done === 1 ? "" : "s"}`);
        setStep("compose");
      } else {
        toast.error(
          `${failed} email${failed === 1 ? "" : "s"} failed. Review the highlighted errors below.`,
        );
        setStep("compose");
      }
    } finally {
      lock.current = false;
      stopRef.current = false;
      setStopping(false);
      setBusyAction(null);
      setProgress("");
    }
  }

  async function skipGroup() {
    if (!activeGroup || lock.current || activeCandidates.length === 0) return;
    lock.current = true;
    setBusyAction("skip");
    setSkipConfirmOpen(false);
    try {
      const result = await batchSkipRecruitmentEmails(
        roleId,
        activeCandidates.map((c) => c.candidate_id),
      );
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      const skippedUpdates: Record<string, "sent" | "skipped"> = {};
      setStatuses((prev) => {
        const next = { ...prev };
        for (const c of activeCandidates) {
          next[c.candidate_id] = "skipped";
          skippedUpdates[c.candidate_id] = "skipped";
        }
        return next;
      });
      onCompleted(skippedUpdates);
      toast.success(`Skipped ${activeCandidates.length} email(s)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not skip emails.");
    } finally {
      lock.current = false;
      setBusyAction(null);
    }
  }

  function toggleAllVisible(selectAll: boolean) {
    if (!activeGroup) return;
    setExcludedIds((prev) => {
      const next = new Set(prev);
      for (const c of activeGroup.candidates) {
        if (statuses[c.candidate_id] === "sent" || statuses[c.candidate_id] === "skipped") {
          continue;
        }
        if (selectAll) next.delete(c.candidate_id);
        else next.add(c.candidate_id);
      }
      return next;
    });
  }

  async function handleClose() {
    if (lock.current) return;
    const hasPendingUnsent =
      (data?.groups ?? []).some((g) =>
        g.candidates.some(
          (c) =>
            statuses[c.candidate_id] !== "sent" && statuses[c.candidate_id] !== "skipped",
        ),
      );
    if (
      dirty &&
      hasPendingUnsent &&
      !(await confirmDiscard(
        "Discard unsaved batch email edits? Any emails already sent remain completed.",
      ))
    ) {
      return;
    }
    onClose();
  }

  const busy = busyAction !== null;
  const visibleFields = activeGroup
    ? visibleEmailFields(activeGroup.field_definitions, activeState.fields)
    : [];
  const customErrorId = `${uid}-batch-custom-error`;
  const selectableCount = (activeGroup?.candidates ?? []).filter(
    (c) => statuses[c.candidate_id] !== "sent" && statuses[c.candidate_id] !== "skipped",
  ).length;
  const allSelected = selectableCount > 0 && activeCandidates.length === selectableCount;

  return (
    <Dialog open onOpenChange={(open) => !open && void handleClose()}>
      <DialogContent className="flex max-h-[92dvh] max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-4 text-primary" aria-hidden="true" />
            <span>
              {step === "confirm" ? "Review & Send Batch Emails" : "Batch Candidate Emails"} ·{" "}
              {roleTitle}
            </span>
          </DialogTitle>
          <DialogDescription>
            {step === "confirm"
              ? "Verify the recipient count and message below before sending external emails."
              : "Candidates are grouped by pending stage email. Select recipients, fill shared details, and preview."}
          </DialogDescription>
        </DialogHeader>

        {!data && !loadError && (
          <p role="status" aria-live="polite" className="p-6 text-sm text-muted-foreground">
            Grouping candidates by pending email template…
          </p>
        )}

        {loadError && (
          <div className="p-6 text-sm text-destructive" role="alert">
            {loadError}
          </div>
        )}

        {data && data.groups.length === 0 && (
          <div className="p-6 text-sm text-muted-foreground">
            None of the selected applicants have a pending stage email.
          </div>
        )}

        {data && activeGroup && (
          <>
            {data.groups.length > 1 && step === "compose" && (
              <div
                className="flex shrink-0 flex-wrap gap-2 border-b bg-muted/30 px-6 py-2.5"
                role="group"
                aria-label="Email template groups"
              >
                {data.groups.map((group) => {
                  const remaining = group.candidates.filter(
                    (c) =>
                      statuses[c.candidate_id] !== "sent" &&
                      statuses[c.candidate_id] !== "skipped",
                  ).length;
                  const isActive = group.template === activeGroup.template;
                  return (
                    <Button
                      key={group.template}
                      type="button"
                      size="sm"
                      disabled={busy}
                      variant={isActive ? "default" : "outline"}
                      aria-pressed={isActive}
                      onClick={() => {
                        setActiveGroupKey(group.template);
                        setPreviewIdx(0);
                      }}
                    >
                      {group.label} ({remaining}/{group.candidates.length})
                    </Button>
                  );
                })}
              </div>
            )}

            {step === "compose" ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 space-y-6">
                {/* Shared template fields */}
                {visibleFields.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold">Shared email details</h3>
                    {activeState.customMode ? (
                      <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Using custom wording — template fields are locked. Switch back to &ldquo;Use template&rdquo; to edit structured fields.
                        </span>
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {visibleFields.map((field) => {
                          const inputId = `${uid}-${activeGroup.template}-${field.key}`;
                          return (
                            <div key={field.key} className="space-y-1">
                              <Label htmlFor={inputId}>
                                {field.label}
                                {field.required ? " *" : ""}
                              </Label>
                              {field.type === "select" ? (
                                <Select
                                  value={String(activeState.fields[field.key] ?? "")}
                                  onValueChange={(value) =>
                                    updateGroupState(activeGroup.template, {
                                      fields: { ...activeState.fields, [field.key]: value },
                                    })
                                  }
                                >
                                  <SelectTrigger id={inputId} aria-required={field.required}>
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
                                  aria-required={field.required}
                                  value={String(activeState.fields[field.key] ?? "")}
                                  onChange={(e) =>
                                    updateGroupState(activeGroup.template, {
                                      fields: {
                                        ...activeState.fields,
                                        [field.key]: e.target.value,
                                      },
                                    })
                                  }
                                />
                              ) : (
                                <Input
                                  id={inputId}
                                  type={field.type}
                                  required={field.required}
                                  aria-required={field.required}
                                  value={String(activeState.fields[field.key] ?? "")}
                                  onChange={(e) =>
                                    updateGroupState(activeGroup.template, {
                                      fields: {
                                        ...activeState.fields,
                                        [field.key]: e.target.value,
                                      },
                                    })
                                  }
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Recipients */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        Recipients ({activeCandidates.length} of {activeGroup.candidates.length})
                      </h3>
                      {selectableCount > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={busy}
                          onClick={() => toggleAllVisible(!allSelected)}
                        >
                          {allSelected ? "Deselect all" : "Select all"}
                        </Button>
                      )}
                    </div>
                    <div className="divide-y rounded-md border">
                      {activeGroup.candidates.map((c, idx) => {
                        const st = statuses[c.candidate_id];
                        const isExcluded = excludedIds.has(c.candidate_id);
                        const isDone = st === "sent" || st === "skipped";
                        const isFailed = st === "failed";
                        const isPreviewing = idx === safePreviewIdx;
                        const errMsg = errorsByCandidate[c.candidate_id];
                        return (
                          <div
                            key={c.candidate_id}
                            className={`flex items-start gap-3 px-3 py-2.5 text-sm transition-colors ${
                              isFailed
                                ? "bg-destructive/5"
                                : isPreviewing
                                  ? "bg-primary/5"
                                  : ""
                            }`}
                          >
                            <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={!isExcluded}
                                disabled={busy || isDone}
                                aria-label={`Include ${c.name} in batch`}
                                onCheckedChange={(checked) => {
                                  setExcludedIds((prev) => {
                                    const next = new Set(prev);
                                    if (checked) next.delete(c.candidate_id);
                                    else next.add(c.candidate_id);
                                    return next;
                                  });
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewIdx(idx)}
                              aria-current={isPreviewing ? "true" : undefined}
                              className="min-w-0 flex-1 text-left focus:outline-none focus-visible:underline"
                            >
                              <div className="truncate font-medium">{c.name}</div>
                              <div className="truncate text-xs text-muted-foreground">
                                {c.email || "No email on file"}
                              </div>
                              {isFailed && errMsg && (
                                <p className="mt-1 text-xs text-destructive">{errMsg}</p>
                              )}
                            </button>
                            <div className="shrink-0 pt-0.5">
                              {!c.valid_email && (
                                <Badge variant="destructive" className="text-[11px]">
                                  No email
                                </Badge>
                              )}
                              {st === "sending" && (
                                <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
                              )}
                              {st === "sent" && (
                                <Badge variant="outline" className="text-emerald-700 dark:text-emerald-400 text-[11px]">
                                  <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                                  Sent
                                </Badge>
                              )}
                              {st === "skipped" && (
                                <Badge variant="secondary" className="text-[11px]">
                                  <SkipForward className="mr-1 size-3" aria-hidden="true" />
                                  Skipped
                                </Badge>
                              )}
                              {isFailed && (
                                <Badge variant="destructive" className="text-[11px]">
                                  <XCircle className="mr-1 size-3" aria-hidden="true" />
                                  Failed
                                </Badge>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Preview / Custom */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">
                        {activeState.customMode && !activeState.customPreview
                          ? "Custom wording"
                          : "Live preview"}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {activeState.customMode && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 px-2 text-xs"
                            onClick={() =>
                              updateGroupState(activeGroup.template, {
                                customPreview: !activeState.customPreview,
                              })
                            }
                          >
                            <Eye className="size-3" aria-hidden="true" />
                            {activeState.customPreview ? "Edit" : "Preview"}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 gap-1 px-2 text-xs"
                          aria-pressed={activeState.customMode}
                          onClick={() => void toggleCustomWording()}
                        >
                          <Edit3 className="size-3" aria-hidden="true" />
                          {activeState.customMode ? "Use template" : "Customize"}
                        </Button>
                      </div>
                    </div>

                    {previewCandidate && (
                      <div className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-1.5 text-xs">
                        <span className="truncate">
                          Previewing:{" "}
                          <span className="font-medium">{previewCandidate.name}</span> (
                          {safePreviewIdx + 1} of {previewList.length})
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label="Previous candidate preview"
                            disabled={safePreviewIdx === 0}
                            onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}
                          >
                            <ChevronLeft className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label="Next candidate preview"
                            disabled={safePreviewIdx >= previewList.length - 1}
                            onClick={() =>
                              setPreviewIdx((i) => Math.min(previewList.length - 1, i + 1))
                            }
                          >
                            <ChevronRight className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="rounded-md border bg-muted/20 p-3 text-xs space-y-1">
                      <div>
                        <span className="text-muted-foreground">To:</span>{" "}
                        {previewCandidate?.email || "—"}
                      </div>
                      <div>
                        <span className="text-muted-foreground">CC:</span> {data.cc || "None"}
                      </div>
                      {data.reply_to && (
                        <div>
                          <span className="text-muted-foreground">Reply to:</span>{" "}
                          {data.reply_to}
                        </div>
                      )}
                    </div>

                    {activeState.customMode && !activeState.customPreview ? (
                      <div className="space-y-2.5 rounded-md border bg-muted/10 p-3">
                        <p className="text-[11px] text-muted-foreground">
                          Supported tokens: <code>{"{{applicant_name}}"}</code> and{" "}
                          <code>{"{{role_title}}"}</code>.
                        </p>
                        <div className="space-y-1">
                          <Label htmlFor={`${uid}-batch-custom-subject`} className="text-xs">
                            Subject
                          </Label>
                          <Input
                            id={`${uid}-batch-custom-subject`}
                            value={activeState.customSubject}
                            aria-invalid={customInvalid}
                            aria-describedby={customInvalid ? customErrorId : undefined}
                            onChange={(e) =>
                              updateGroupState(activeGroup.template, {
                                customSubject: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`${uid}-batch-custom-body`} className="text-xs">
                            Body
                          </Label>
                          <Textarea
                            id={`${uid}-batch-custom-body`}
                            rows={8}
                            value={activeState.customBody}
                            aria-invalid={customInvalid}
                            aria-describedby={customInvalid ? customErrorId : undefined}
                            onChange={(e) =>
                              updateGroupState(activeGroup.template, {
                                customBody: e.target.value,
                              })
                            }
                          />
                        </div>
                        {customEmpty && (
                          <p id={customErrorId} className="text-xs text-destructive" role="alert">
                            Subject and body are both required.
                          </p>
                        )}
                        {customPlaceholders && (
                          <p id={customErrorId} className="text-xs text-destructive" role="alert">
                            Replace all unresolved placeholders before sending.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-md border bg-muted/20 p-3 text-sm whitespace-pre-wrap">
                        <p className="font-medium mb-2">{previewContent.subject}</p>
                        <p>{previewContent.body}</p>
                      </div>
                    )}

                    {data.signature_html && (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                          HR signature preview
                        </summary>
                        <iframe
                          title="HR signature preview"
                          sandbox=""
                          referrerPolicy="no-referrer"
                          className="mt-2 h-40 w-full rounded-md border bg-white"
                          srcDoc={`<!doctype html><html><body style="margin:0;padding:8px;background:#fff;color:#111;font-family:system-ui,sans-serif;font-size:13px;">${data.signature_html}</body></html>`}
                        />
                      </details>
                    )}
                  </div>
                </div>

                {missingFieldLabels.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Required before sending:{" "}
                    <span className="font-medium text-foreground">
                      {missingFieldLabels.join(", ")}
                    </span>
                  </p>
                )}
              </div>
            ) : (
              /* Step 2: Review & Confirm */
              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">Template Group</p>
                    <p className="mt-0.5 text-sm font-semibold">{activeGroup.label}</p>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">Emails to Send</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums">
                      {sendableCandidates.length} recipient
                      {sendableCandidates.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">Excluded / Invalid</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums">
                      {activeGroup.candidates.length - sendableCandidates.length}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Sample email ({previewCandidate?.name ?? sendableCandidates[0]?.name})
                  </p>
                  <div className="rounded-md border bg-muted/20 p-4 text-sm whitespace-pre-wrap">
                    <p className="font-semibold mb-2">{previewContent.subject}</p>
                    <p>{previewContent.body}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-6 py-3">
              <div
                className="text-xs text-muted-foreground"
                role="status"
                aria-live="polite"
                aria-atomic="true"
              >
                {progress || `${sendableCandidates.length} ready to send`}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {step === "compose" ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-muted-foreground hover:text-foreground"
                      disabled={busy || activeCandidates.length === 0}
                      onClick={() => setSkipConfirmOpen(true)}
                    >
                      {busyAction === "skip" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <SkipForward className="size-4" aria-hidden="true" />
                      )}
                      {busyAction === "skip"
                        ? "Skipping…"
                        : `Skip group (${activeCandidates.length})`}
                    </Button>
                    {failedCandidates.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy || !fieldsValid || customInvalid}
                        onClick={() => void sendGroup(true)}
                      >
                        Retry failed ({failedCandidates.length})
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled={
                        busy || sendableCandidates.length === 0 || !fieldsValid || customInvalid
                      }
                      onClick={() => setStep("confirm")}
                    >
                      <Send className="size-4" aria-hidden="true" />
                      Review &amp; Send ({sendableCandidates.length})
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void handleClose()}
                    >
                      Close
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setStep("compose")}
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      Back to edit
                    </Button>
                    {busyAction === "send" && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={stopping}
                        onClick={() => {
                          stopRef.current = true;
                          setStopping(true);
                        }}
                      >
                        <Square className="size-3.5" aria-hidden="true" />
                        {stopping ? "Stopping…" : "Stop remaining"}
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled={busy || sendableCandidates.length === 0}
                      onClick={() => void sendGroup(false)}
                    >
                      {busyAction === "send" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Send className="size-4" aria-hidden="true" />
                      )}
                      {busyAction === "send"
                        ? "Sending…"
                        : `Confirm & Send to ${sendableCandidates.length}`}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>

      <AlertDialog open={skipConfirmOpen} onOpenChange={setSkipConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Skip {activeCandidates.length} pending email(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              No emails will be sent to these {activeCandidates.length} applicant(s) for this stage. You can still advance them in the pipeline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void skipGroup()}>
              Skip group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {discardDialog}
    </Dialog>
  );
}
