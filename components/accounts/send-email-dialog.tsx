"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Mail, Loader2, Send, Plus, Search, X } from "lucide-react";
import { useEmployees } from "@/lib/api/hooks/use-employees";

interface SendEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultRecipientEmail: string;
  defaultBccOfficerId?: string | null;
  subsidiaryEmail: string;
  subsidiaryName: string;
  onSend: (recipient: string, customNote: string, bcc: string[]) => Promise<void>;
  isSending: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SendEmailDialog({
  open,
  onOpenChange,
  defaultRecipientEmail,
  defaultBccOfficerId,
  subsidiaryEmail,
  subsidiaryName,
  onSend,
  isSending,
}: SendEmailDialogProps) {
  const [recipient, setRecipient] = useState(defaultRecipientEmail);
  const [customNote, setCustomNote] = useState("");
  const [bccEmails, setBccEmails] = useState<string[]>([]);
  const [bccQuery, setBccQuery] = useState("");
  const [showBccDropdown, setShowBccDropdown] = useState(false);
  const [bccTouched, setBccTouched] = useState(false);

  const { data: employeesData } = useEmployees({
    limit: 1000,
    status: "Active",
  });

  const activeStaff = useMemo(
    () => (employeesData?.items || []).filter((emp) => Boolean(emp.email?.trim())),
    [employeesData?.items]
  );

  const staffByEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const emp of activeStaff) {
      const email = emp.email.trim().toLowerCase();
      const fullName = `${emp.firstName} ${emp.lastName}`.trim();
      if (fullName) {
        map.set(email, fullName);
      }
    }
    return map;
  }, [activeStaff]);

  // Sync recipient state when default value changes
  useEffect(() => {
    setRecipient(defaultRecipientEmail);
  }, [defaultRecipientEmail]);

  // Reset fields on modal close
  useEffect(() => {
    if (!open) {
      setCustomNote("");
      setBccEmails([]);
      setBccQuery("");
      setShowBccDropdown(false);
      setBccTouched(false);
    }
  }, [open]);

  // Auto-prefill assigned CRM officer's email when dialog opens
  useEffect(() => {
    if (!open || bccTouched || !defaultBccOfficerId) return;
    const officer = activeStaff.find((emp) => emp.id === defaultBccOfficerId);
    if (officer?.email) {
      setBccEmails([officer.email.trim().toLowerCase()]);
    }
  }, [open, bccTouched, defaultBccOfficerId, activeStaff]);

  const filteredStaff = useMemo(() => {
    const query = bccQuery.trim().toLowerCase();
    return activeStaff
      .filter((emp) => {
        const email = emp.email.trim().toLowerCase();
        if (bccEmails.includes(email)) return false;
        if (!query) return true;
        const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
        return fullName.includes(query) || email.includes(query);
      })
      .slice(0, 8);
  }, [activeStaff, bccEmails, bccQuery]);

  const normalizedQuery = bccQuery.trim().toLowerCase();
  const canAddCustomEmail =
    EMAIL_REGEX.test(normalizedQuery) && !bccEmails.includes(normalizedQuery);

  const addBccEmail = (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !EMAIL_REGEX.test(normalized)) return;
    setBccTouched(true);
    setBccEmails((prev) => (prev.includes(normalized) ? prev : [...prev, normalized]));
    setBccQuery("");
    setShowBccDropdown(false);
  };

  const removeBccEmail = (email: string) => {
    setBccTouched(true);
    setBccEmails((prev) => prev.filter((item) => item !== email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipient.trim()) return;
    await onSend(recipient, customNote, bccEmails);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader className="pb-2 border-b">
          <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-800 uppercase tracking-tight">
            <Mail className="h-5 w-5 text-sky-600" />
            Send Invoice via Email
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground mt-1">
            Dispatch this invoice directly to your client. It will be sent via the <strong>{subsidiaryName}</strong> SMTP server.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-3">
          {/* Recipient Address */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">Client Email (Recipient)</Label>
            <Input
              type="email"
              placeholder="client@example.com"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              required
              disabled={isSending}
              className="text-xs bg-background focus:ring-primary/20"
            />
          </div>

          {/* Additional BCC (Assigned Officer / Custom Email) */}
          <div className="space-y-1.5 relative">
            <Label className="text-xs font-semibold text-slate-600">
              Additional BCC (Assigned Officer / Custom Email)
            </Label>

            {bccEmails.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {bccEmails.map((email) => {
                  const staffName = staffByEmail.get(email);
                  return (
                    <Badge
                      key={email}
                      variant="secondary"
                      className="text-[11px] bg-sky-50 text-sky-800 border border-sky-200 flex items-center gap-1 pr-1"
                    >
                      <span>{staffName ? `${staffName} (${email})` : email}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${email}`}
                        disabled={isSending}
                        onClick={() => removeBccEmail(email)}
                        className="rounded-full p-0.5 hover:bg-sky-200/60 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search active staff or type a custom email..."
                value={bccQuery}
                onChange={(e) => {
                  setBccQuery(e.target.value);
                  setShowBccDropdown(true);
                }}
                onFocus={() => setShowBccDropdown(true)}
                onBlur={() => setTimeout(() => setShowBccDropdown(false), 180)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (canAddCustomEmail) {
                      addBccEmail(normalizedQuery);
                    } else if (filteredStaff.length === 1) {
                      addBccEmail(filteredStaff[0].email);
                    }
                  }
                }}
                disabled={isSending}
                className="pl-8 text-xs bg-background focus:ring-primary/20"
              />
            </div>

            {showBccDropdown && (filteredStaff.length > 0 || canAddCustomEmail) && (
              <div className="absolute z-20 w-full bg-popover text-popover-foreground border rounded-md shadow-lg max-h-48 overflow-y-auto mt-1 divide-y divide-border">
                {canAddCustomEmail && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addBccEmail(normalizedQuery);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-muted cursor-pointer flex items-center gap-1.5 text-sky-700 font-medium"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add custom email &ldquo;{normalizedQuery}&rdquo;
                  </button>
                )}
                {filteredStaff.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addBccEmail(emp.email);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-muted cursor-pointer flex flex-col gap-0.5"
                  >
                    <span className="font-semibold text-slate-800">
                      {emp.firstName} {emp.lastName}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{emp.email}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Copy Addresses Information */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">Automatic Copies</Label>
            <div className="flex flex-wrap gap-1.5 p-2 bg-slate-50 border rounded-lg max-h-20 overflow-y-auto select-none">
              <Badge variant="secondary" className="text-[10px] bg-slate-100 text-slate-600 hover:bg-slate-100 cursor-default">
                account@aspomtravels.com (live BCC)
              </Badge>
              <Badge variant="secondary" className="text-[10px] bg-amber-100 text-amber-800 hover:bg-amber-100 cursor-default">
                it@aspomtravels.com (test BCC)
              </Badge>
              {subsidiaryEmail && (
                <Badge variant="secondary" className="text-[10px] bg-slate-100 text-slate-600 hover:bg-slate-100 cursor-default">
                  {subsidiaryEmail} (CC · brand)
                </Badge>
              )}
            </div>
            <p className="text-[9px] text-muted-foreground italic leading-normal">
              Test mode is enabled by backend configuration: it sends to this recipient, BCCs IT, and suppresses live copies. Normal sends BCC Accounts (plus any additional BCCs) and CC the subsidiary contact.
            </p>
          </div>

          {/* Custom Message Note */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-600">Custom Email Message (Optional)</Label>
            <Textarea
              placeholder="Hi, please find the invoice for your bookings attached..."
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              disabled={isSending}
              rows={4}
              className="text-xs bg-background resize-none focus:ring-primary/20"
            />
          </div>

          <DialogFooter className="pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSending}
              className="cursor-pointer text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSending || !recipient}
              className="bg-primary hover:bg-primary/95 text-primary-foreground font-semibold flex items-center gap-1.5 cursor-pointer text-xs"
            >
              {isSending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Send Invoice
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
