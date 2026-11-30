"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, addMonths, format } from "date-fns";
import { Loader2, Plus } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Employee } from "@/lib/api/employees";
import { createCustomProbation } from "@/lib/api/probation";

type DurationPreset = "1_week" | "2_weeks" | "1_month" | "3_months" | "custom";

const PRESET_LABELS: Record<DurationPreset, string> = {
  "1_week": "1 Week",
  "2_weeks": "2 Weeks",
  "1_month": "1 Month",
  "3_months": "3 Months",
  custom: "Custom Date",
};

function computeEndDate(startDateStr: string, preset: DurationPreset): string {
  const base = startDateStr ? new Date(`${startDateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return startDateStr;
  switch (preset) {
    case "1_week":
      return format(addDays(base, 7), "yyyy-MM-dd");
    case "2_weeks":
      return format(addDays(base, 14), "yyyy-MM-dd");
    case "1_month":
      return format(addMonths(base, 1), "yyyy-MM-dd");
    case "3_months":
      return format(addMonths(base, 3), "yyyy-MM-dd");
    default:
      return startDateStr;
  }
}

interface CreateCustomProbationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  preselectedUserId?: string | null;
  onCreated: () => void;
}

export function CreateCustomProbationDialog({
  open,
  onOpenChange,
  employees,
  preselectedUserId,
  onCreated,
}: CreateCustomProbationDialogProps) {
  const todayStr = format(new Date(), "yyyy-MM-dd");

  const [userId, setUserId] = useState(preselectedUserId || "");
  const [staffSearch, setStaffSearch] = useState("");
  const [preset, setPreset] = useState<DurationPreset>("2_weeks");
  const [title, setTitle] = useState("2-Week Custom Probation");
  const [reason, setReason] = useState("");
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(computeEndDate(todayStr, "2_weeks"));
  const [notifyStaff, setNotifyStaff] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      const nextToday = format(new Date(), "yyyy-MM-dd");
      setUserId(preselectedUserId || "");
      setStaffSearch("");
      setPreset("2_weeks");
      setTitle("2-Week Custom Probation");
      setReason("");
      setStartDate(nextToday);
      setEndDate(computeEndDate(nextToday, "2_weeks"));
      setNotifyStaff(true);
    }
  }, [open, preselectedUserId]);

  const filteredEmployees = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (!q) return true;
      const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        emp.staff_id.toLowerCase().includes(q) ||
        (emp.department || "").toLowerCase().includes(q)
      );
    });
  }, [employees, staffSearch]);

  function handlePresetChange(nextPreset: DurationPreset) {
    setPreset(nextPreset);
    if (nextPreset !== "custom") {
      setEndDate(computeEndDate(startDate, nextPreset));
      if (
        !title ||
        title.endsWith("Custom Probation") ||
        title === "Custom Probation Period"
      ) {
        setTitle(`${PRESET_LABELS[nextPreset]} Custom Probation`);
      }
    }
  }

  function handleStartDateChange(nextStart: string) {
    setStartDate(nextStart);
    if (preset !== "custom") {
      setEndDate(computeEndDate(nextStart, preset));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) {
      toast.error("Please select a staff member.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a title for this probation period.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      toast.error("End date must be on or after the start date.");
      return;
    }

    setSubmitting(true);
    try {
      await createCustomProbation({
        user_id: userId,
        title: title.trim(),
        reason: reason.trim() || undefined,
        start_date: startDate,
        end_date: endDate,
        notify_staff: notifyStaff,
      });
      toast.success("Custom probation period created.");
      onOpenChange(false);
      onCreated();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create custom probation.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Put Staff on Custom Probation</DialogTitle>
          <DialogDescription>
            Create a separate short-term or custom probation period (e.g. 1 week, 2 weeks) for any active staff member.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="custom-probation-staff">Staff Member</Label>
            {!preselectedUserId && (
              <Input
                placeholder="Search staff by name, ID, or department..."
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                className="h-8 text-xs"
              />
            )}
            <Select
              value={userId}
              onValueChange={setUserId}
              disabled={!!preselectedUserId || submitting}
            >
              <SelectTrigger id="custom-probation-staff">
                <SelectValue placeholder="Select staff member" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {filteredEmployees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.firstName} {emp.lastName} ({emp.staff_id})
                    {emp.department ? ` · ${emp.department}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Duration Preset</Label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PRESET_LABELS) as DurationPreset[]).map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant={preset === key ? "default" : "outline"}
                  onClick={() => handlePresetChange(key)}
                  disabled={submitting}
                >
                  {PRESET_LABELS[key]}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="custom-probation-start">Start Date</Label>
              <Input
                id="custom-probation-start"
                type="date"
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                required
                disabled={submitting}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="custom-probation-end">End Date</Label>
              <Input
                id="custom-probation-end"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => {
                  setPreset("custom");
                  setEndDate(e.target.value);
                }}
                required
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="custom-probation-title">Title</Label>
            <Input
              id="custom-probation-title"
              placeholder="e.g. 2-Week Punctuality & SLA Review"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              required
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="custom-probation-reason">Reason / Focus Areas</Label>
            <Textarea
              id="custom-probation-reason"
              placeholder="Outline expectations, targets, or reasons for placing the staff member on this probation..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              disabled={submitting}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="custom-probation-notify" className="text-sm font-medium">
                Notify staff member
              </Label>
              <p className="text-xs text-muted-foreground">
                Send an email and push alert to the employee and display on their profile.
              </p>
            </div>
            <Switch
              id="custom-probation-notify"
              checked={notifyStaff}
              onCheckedChange={setNotifyStaff}
              disabled={submitting}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" />
                  Create Probation
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
