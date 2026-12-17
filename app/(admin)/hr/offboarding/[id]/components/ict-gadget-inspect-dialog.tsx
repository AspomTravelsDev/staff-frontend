"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CheckCheck, ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  inspectExitGadget,
  type AssignedGadgetSummary,
  type GadgetChecklistMap,
} from "@/lib/api/exit-cases";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const CHECKLIST_KEYS: Array<{ key: keyof Required<GadgetChecklistMap>; label: string }> = [
  { key: "screen", label: "Screen / Display" },
  { key: "charger", label: "Charger / Power" },
  { key: "buttons", label: "Buttons / Keys" },
  { key: "battery", label: "Battery" },
  { key: "ports", label: "Ports" },
  { key: "cameraMic", label: "Camera / Mic" },
  { key: "overall", label: "Overall Body" },
];

const QUICK_CHIPS = ["Good", "Scratched", "Damaged", "Missing"] as const;

export function formatAssetTag(tag: string): string {
  return tag.length > 16 ? `${tag.slice(0, 12)}…` : tag;
}

type ConditionRating = "Excellent" | "Good" | "Fair" | "Poor" | "Broken" | "Lost";

function buildBaselineChecklist(gadget: AssignedGadgetSummary) {
  const source = gadget.assigned_checklist || {};
  return {
    screen: source.screen || "Good",
    charger: source.charger || "Good",
    buttons: source.buttons || "Good",
    battery: source.battery || "Good",
    ports: source.ports || "Good",
    cameraMic: source.cameraMic || "Good",
    overall: source.overall || "Good",
  };
}

function buildInitialChecklist(gadget: AssignedGadgetSummary) {
  const source = gadget.return_checklist || gadget.assigned_checklist || {};
  return {
    screen: source.screen || "Good",
    charger: source.charger || "Good",
    buttons: source.buttons || "Good",
    battery: source.battery || "Good",
    ports: source.ports || "Good",
    cameraMic: source.cameraMic || "Good",
    overall: source.overall || "Good",
  };
}

export function IctGadgetInspectDialog({
  gadget,
  exitCaseId,
  disabled,
}: {
  gadget: AssignedGadgetSummary;
  exitCaseId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const idPrefix = useId();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const alreadyInspected = Boolean(gadget.return_condition_rating);
  const [rating, setRating] = useState<ConditionRating>(
    (gadget.return_condition_rating as ConditionRating) ||
      (gadget.assigned_condition_rating as ConditionRating) ||
      "Good"
  );
  const [fee, setFee] = useState<number>(gadget.damage_assessment_fee || 0);
  const [details, setDetails] = useState<string>(
    gadget.return_condition_details || gadget.assigned_condition_details || ""
  );
  const [notes, setNotes] = useState<string>(gadget.officer_notes || "");
  const [checklist, setChecklist] = useState(() => buildInitialChecklist(gadget));

  useEffect(() => {
    if (!open) return;
    setRating(
      (gadget.return_condition_rating as ConditionRating) ||
        (gadget.assigned_condition_rating as ConditionRating) ||
        "Good"
    );
    setFee(gadget.damage_assessment_fee || 0);
    setDetails(gadget.return_condition_details || gadget.assigned_condition_details || "");
    setNotes(gadget.officer_notes || "");
    setChecklist(buildInitialChecklist(gadget));
  }, [open, gadget]);

  const handleMatchAssigned = () => {
    setRating((gadget.assigned_condition_rating as ConditionRating) || "Good");
    setFee(0);
    setChecklist(buildBaselineChecklist(gadget));
    setDetails("");
  };

  const diffCount = CHECKLIST_KEYS.reduce((count, { key }) => {
    const baselineVal = gadget.assigned_checklist?.[key] || "—";
    const returnVal = checklist[key];
    const changed =
      baselineVal !== "—" &&
      baselineVal.trim().toLowerCase() !== returnVal.trim().toLowerCase();
    return count + (changed ? 1 : 0);
  }, 0);

  if (!gadget.assignment_id) {
    return null;
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await inspectExitGadget(gadget.assignment_id!, exitCaseId, {
        decision: "approved",
        return_condition_rating: rating,
        return_condition_details: details.trim() || null,
        damage_assessment_fee: Number(fee) || 0,
        notes: notes.trim() || null,
        return_checklist: checklist,
      });

      if (res.error) {
        toast.error(res.error);
        return;
      }

      toast.success(
        Number(fee) > 0 || ["Poor", "Broken", "Lost"].includes(rating)
          ? "Inspection saved and damage obligation synced to Finance."
          : "Gadget return inspection saved."
      );
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant={alreadyInspected ? "outline" : "default"} disabled={disabled}>
          <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
          {alreadyInspected ? "Edit Inspection" : "Inspect Return"}
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Inspect Returned Gadget — {gadget.name}</DialogTitle>
          <DialogDescription>
            Compare the condition when assigned against the returned condition and record any differences or damage fees.
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
            {gadget.category && <Badge variant="secondary">{gadget.category}</Badge>}
            {gadget.serial_number && <span className="font-mono">SN: {gadget.serial_number}</span>}
            {gadget.asset_tag && (
              <span className="font-mono" title={gadget.asset_tag}>
                Tag: {formatAssetTag(gadget.asset_tag)}
              </span>
            )}
          </div>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Baseline vs Return Header */}
          <div className="grid gap-4 rounded-lg border bg-muted/30 p-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                When Assigned (Baseline)
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {gadget.assigned_condition_rating || "Not Recorded"}
                </Badge>
                {gadget.assigned_at && (
                  <span className="text-xs text-muted-foreground">
                    on {format(new Date(gadget.assigned_at), "d MMM yyyy")}
                  </span>
                )}
              </div>
              {gadget.assigned_condition_details && (
                <p className="text-xs text-muted-foreground">{gadget.assigned_condition_details}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Return Assessment
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`${idPrefix}-rating`} className="text-xs font-medium">
                    Return Condition
                  </Label>
                  <Select value={rating} onValueChange={(v) => setRating(v as ConditionRating)}>
                    <SelectTrigger id={`${idPrefix}-rating`} className="h-9 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Excellent">Excellent</SelectItem>
                      <SelectItem value="Good">Good</SelectItem>
                      <SelectItem value="Fair">Fair</SelectItem>
                      <SelectItem value="Poor">Poor</SelectItem>
                      <SelectItem value="Broken">Broken</SelectItem>
                      <SelectItem value="Lost">Lost</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${idPrefix}-fee`} className="text-xs font-medium">
                    Damage Fee (₦)
                  </Label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
                    >
                      ₦
                    </span>
                    <Input
                      id={`${idPrefix}-fee`}
                      type="number"
                      min={0}
                      className="h-9 pl-7 text-sm tabular-nums"
                      value={fee}
                      onChange={(e) => setFee(Number(e.target.value) || 0)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 7-Point Checklist Comparison */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  7-Point Hardware Checklist
                </span>
                {diffCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/50 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                  >
                    {diffCount} {diffCount === 1 ? "difference" : "differences"}
                  </Badge>
                )}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={handleMatchAssigned}>
                <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
                Matches Assigned (No Issues)
              </Button>
            </div>

            <div className="hidden gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:grid-cols-12">
              <div className="sm:col-span-3">Component</div>
              <div className="sm:col-span-3">When Assigned</div>
              <div className="sm:col-span-6">On Return</div>
            </div>
            <div className="divide-y rounded-lg border">
              {CHECKLIST_KEYS.map(({ key, label }) => {
                const baselineVal = gadget.assigned_checklist?.[key] || "—";
                const returnVal = checklist[key];
                const changed =
                  baselineVal !== "—" &&
                  baselineVal.trim().toLowerCase() !== returnVal.trim().toLowerCase();
                return (
                  <div
                    key={key}
                    className="grid grid-cols-1 items-start gap-2 p-3 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="space-y-0.5 sm:col-span-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium">{label}</span>
                        {changed && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/50 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
                          >
                            Changed
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground sm:hidden">
                        Assigned: <span className="font-medium text-foreground">{baselineVal}</span>
                      </div>
                    </div>
                    <div className="hidden text-sm text-muted-foreground sm:col-span-3 sm:block">
                      {baselineVal}
                    </div>
                    <div className="space-y-1.5 sm:col-span-6">
                      <Input
                        required
                        aria-label={`${label} return condition`}
                        className={`h-9 text-sm ${changed ? "border-amber-500/70 bg-amber-500/5" : ""}`}
                        value={returnVal}
                        onChange={(e) => setChecklist({ ...checklist, [key]: e.target.value })}
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_CHIPS.map((chip) => {
                          const isActive = returnVal.trim().toLowerCase() === chip.toLowerCase();
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setChecklist({ ...checklist, [key]: chip })}
                              className={`rounded border px-2 py-0.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                isActive
                                  ? "border-primary bg-primary/10 font-medium text-primary"
                                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-details`}>Differences / Condition Details</Label>
              <Textarea
                id={`${idPrefix}-details`}
                rows={2}
                className="text-sm"
                placeholder="Note any scratches, missing charger, screen cracks, etc."
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${idPrefix}-notes`}>IT Officer Notes</Label>
              <Textarea
                id={`${idPrefix}-notes`}
                rows={2}
                className="text-sm"
                placeholder="Internal inspection notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Inspection
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
