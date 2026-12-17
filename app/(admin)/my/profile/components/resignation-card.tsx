"use client";

import { useState } from "react";
import { AlertTriangle, ArrowLeft, LogOut, ShieldAlert } from "lucide-react";
import type { ExitCase } from "@/lib/api/exit-cases";
import type { User } from "@/types/user-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { ResignationForm } from "./resignation-form";
import { StaffExitDashboard } from "./staff-exit-dashboard";

export function ResignationCard({
  user,
  exitCase,
}: {
  user: User;
  exitCase: ExitCase | null;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"confirm" | "form">("confirm");
  const [typedName, setTypedName] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  if (exitCase) {
    return <StaffExitDashboard exitCase={exitCase} />;
  }

  const normalizedExpected = user.name.trim().toLowerCase();
  const nameMatches = normalizedExpected.length > 0 && typedName.trim().toLowerCase() === normalizedExpected;
  const canProceed = nameMatches && acknowledged;

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setStep("confirm");
      setTypedName("");
      setAcknowledged(false);
    }
  };

  return (
    <Card className="border-destructive/40 bg-destructive/5">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base text-destructive">
              Danger Zone — Resign from Aspom Travel Agency
            </CardTitle>
            <CardDescription className="mt-1">
              Initiating resignation starts formal offboarding, auto-queues your assigned gadgets for early return, and triggers departmental clearance. Leaving immediately without notice is unpaid and adds your profile to the blacklist.
            </CardDescription>
          </div>
        </div>

        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-destructive/50 text-destructive hover:bg-destructive hover:text-white hover:border-destructive"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Initiate Resignation
            </Button>
          </DialogTrigger>

          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
            {step === "confirm" ? (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-destructive">
                    <ShieldAlert className="h-5 w-5" />
                    Confirm Resignation Initiation
                  </DialogTitle>
                  <DialogDescription>
                    Please confirm your identity before proceeding to the resignation form.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive space-y-1.5">
                    <p className="font-semibold">What happens when you submit a resignation:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>A formal Exit &amp; Offboarding case is created for HR, Finance, ICT, and your Department Head.</li>
                      <li>All gadgets assigned to your custody are automatically queued for early return before your exit date.</li>
                      <li>
                        Choosing <strong>Leave Immediately (Without Notice)</strong> is <strong>without pay</strong> and will automatically add your profile to the company <strong>blacklist</strong>.
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm-full-name">
                      Type your full name (<strong>{user.name}</strong>) to continue
                    </Label>
                    <Input
                      id="confirm-full-name"
                      placeholder={user.name}
                      value={typedName}
                      onChange={(e) => setTypedName(e.target.value)}
                      autoComplete="off"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs">
                    <Checkbox
                      checked={acknowledged}
                      onCheckedChange={(v) => setAcknowledged(Boolean(v))}
                      className="mt-0.5"
                    />
                    <span>
                      I understand that this initiates a formal resignation and offboarding process, and I am ready to provide my resignation details.
                    </span>
                  </label>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={!canProceed}
                    onClick={() => setStep("form")}
                  >
                    Continue to Resignation Form
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => setStep("confirm")}
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                      <DialogTitle>Resignation Details</DialogTitle>
                      <DialogDescription>
                        Complete all required information below to submit your resignation.
                      </DialogDescription>
                    </div>
                  </div>
                </DialogHeader>
                <ResignationForm
                  user={user}
                  onBack={() => setStep("confirm")}
                  onSuccess={() => handleOpenChange(false)}
                />
              </>
            )}
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-xs text-muted-foreground">
          Once submitted, your Exit &amp; Clearance Tracker and Exit Interview will replace this section through your final day.
        </p>
      </CardContent>
    </Card>
  );
}
