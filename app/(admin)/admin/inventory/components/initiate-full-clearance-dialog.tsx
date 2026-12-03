"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmployeeCombobox } from "@/components/inventory/employee-combobox";
import { Employee } from "@/lib/api/employees";
import { initiateFullClearance } from "@/lib/api/inventory";
import { toast } from "sonner";
import { Loader2, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";

interface InitiateFullClearanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  initialStaffId?: string;
}

export function InitiateFullClearanceDialog({
  open,
  onOpenChange,
  employees,
  initialStaffId,
}: InitiateFullClearanceDialogProps) {
  const [selectedStaffId, setSelectedStaffId] = useState<string>(initialStaffId || "");
  const [notes, setNotes] = useState("");
  const [skipStaffHandover, setSkipStaffHandover] = useState(false);
  const [waiverReason, setWaiverReason] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (open) {
      if (initialStaffId) {
        setSelectedStaffId(initialStaffId);
      }
    } else {
      setSelectedStaffId("");
      setNotes("");
      setSkipStaffHandover(false);
      setWaiverReason("");
    }
  }, [open, initialStaffId]);

  useEffect(() => {
    if (!selectedStaffId) return;
    const emp = employees.find((e) => e.id === selectedStaffId);
    if (emp && emp.status === "Inactive") {
      setSkipStaffHandover(true);
    }
  }, [selectedStaffId, employees]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) {
      toast.error("Please select a staff member for offboarding clearance.");
      return;
    }
    if (skipStaffHandover && waiverReason.trim().length < 5) {
      toast.error("Please enter a reason (at least 5 characters) for waiving staff handover.");
      return;
    }

    setLoading(true);

    try {
      const res = await initiateFullClearance(selectedStaffId, notes, {
        skipStaffHandover,
        waiverReason: skipStaffHandover ? waiverReason.trim() : undefined,
      });
      if (!res.success) {
        if (res.error.code === "NO_ASSIGNED_DEVICES") toast.info("No assigned company devices to clear for this staff member.");
        else toast.error(res.error.error || "Failed to initiate full clearance.");
        return;
      }
      if (res.data.length === 0) toast.info("No assigned company devices to clear for this staff member.");
      else toast.success(
        skipStaffHandover
          ? `Full offboarding clearance initiated for ${res.data.length} device(s) with staff handover waived. Ready for IT inspection.`
          : `Full offboarding clearance initiated for ${res.data.length} assigned device(s).`
      );
      onOpenChange(false);
      setSelectedStaffId("");
      setNotes("");
      setSkipStaffHandover(false);
      setWaiverReason("");
      router.refresh();
    } catch {
      toast.error("Could not confirm device clearance. Please refresh Inventory before retrying.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" /> Initiate Full Offboarding Gadget Clearance
          </DialogTitle>
          <DialogDescription>
            Collect and initiate clearance for all company devices currently assigned to an exiting staff member.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="staff">Select Staff Member</Label>
            <EmployeeCombobox
              employees={employees}
              value={selectedStaffId}
              onChange={setSelectedStaffId}
              placeholder="Select employee to clear..."
              includeInactive
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border p-3 bg-muted/20">
            <Checkbox
              id="skipStaffHandoverFull"
              checked={skipStaffHandover}
              onCheckedChange={(checked) => setSkipStaffHandover(checked === true)}
              className="mt-0.5"
            />
            <div className="space-y-0.5">
              <Label htmlFor="skipStaffHandoverFull" className="text-xs font-semibold cursor-pointer">
                Staff unavailable / already left (skip staff handover)
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Skips the employee portal step and routes all devices directly to IT Physical Inspection.
              </p>
            </div>
          </div>

          {skipStaffHandover && (
            <div className="space-y-2">
              <Label htmlFor="waiverReasonFull">
                Handover Waiver Reason <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="waiverReasonFull"
                required
                placeholder="e.g. Staff exited without portal handover; devices recovered by HR/IT."
                value={waiverReason}
                onChange={(e) => setWaiverReason(e.target.value)}
                rows={2}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="notes">Offboarding Notes / Exit Context</Label>
            <Textarea
              id="notes"
              placeholder="e.g. Staff resignation effective end of month..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Initiate Full Clearance
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
