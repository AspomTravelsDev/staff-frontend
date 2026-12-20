"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPublicHoliday, deletePublicHoliday } from "@/lib/api/export-calendar";
import type { ExportPublicHoliday } from "@/lib/export-confirmation";

interface PublicHolidaysDialogProps {
  initialHolidays: ExportPublicHoliday[];
}

export function PublicHolidaysDialog({ initialHolidays }: PublicHolidaysDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [holidays, setHolidays] = useState<ExportPublicHoliday[]>(initialHolidays);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sortedHolidays = [...holidays].sort((a, b) => a.date.localeCompare(b.date));

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!date || !name.trim()) {
      toast.error("Enter both a date and holiday name.");
      return;
    }
    setSaving(true);
    try {
      const res = await createPublicHoliday({ date, name: name.trim() });
      if (!res.success || !res.data) {
        toast.error(res.error || "Could not add public holiday");
        return;
      }
      setHolidays((prev) => [...prev, res.data!]);
      setDate("");
      setName("");
      toast.success("Public holiday added");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await deletePublicHoliday(id);
      if (!res.success) {
        toast.error(res.error || "Could not delete public holiday");
        return;
      }
      setHolidays((prev) => prev.filter((item) => item.id !== id));
      toast.success("Public holiday removed");
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full justify-start">
          <CalendarDays className="size-4" />
          Public holidays
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Public Holidays</DialogTitle>
          <DialogDescription>
            Dates listed here export as Public Holiday and are excluded from absence deductions.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleAdd} className="space-y-3 border-b pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="holiday-date">Date</Label>
              <Input
                id="holiday-date"
                type="date"
                value={date}
                disabled={saving}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="holiday-name">Holiday name</Label>
              <Input
                id="holiday-name"
                type="text"
                maxLength={150}
                placeholder="e.g. Workers' Day"
                value={name}
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
          </div>
          <Button type="submit" size="sm" disabled={saving || !date || !name.trim()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Add holiday
          </Button>
        </form>

        <div className="max-h-60 overflow-y-auto space-y-2">
          {sortedHolidays.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No public holidays recorded in this date range.
            </p>
          ) : (
            sortedHolidays.map((holiday) => (
              <div
                key={holiday.id || holiday.date}
                className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{holiday.name}</p>
                  <p className="text-xs text-muted-foreground">{holiday.date}</p>
                </div>
                {holiday.id && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={deletingId === holiday.id}
                    aria-label={`Remove ${holiday.name}`}
                    onClick={() => void handleDelete(holiday.id!)}
                  >
                    {deletingId === holiday.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
