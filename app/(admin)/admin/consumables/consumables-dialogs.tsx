"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { callAction } from "@/lib/api/action-result";
import {
  adjustConsumable,
  createConsumable,
  issueConsumable,
  restockConsumable,
  updateConsumable,
} from "@/lib/api/consumables.actions";
import type { Employee } from "@/lib/api/employees";
import {
  consumableCategories,
  consumableUnits,
  type ConsumableItem,
} from "@/lib/types/consumables";
import { EmployeeCombobox } from "@/components/inventory/employee-combobox";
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
import { Textarea } from "@/components/ui/textarea";

export function ConsumableFormDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConsumableItem | null;
}) {
  const router = useRouter();
  const isEditing = Boolean(item);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState<string>("Stationery");
  const [unit, setUnit] = useState<string>("pcs");
  const [location, setLocation] = useState("");
  const [currentStock, setCurrentStock] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [reorderQuantity, setReorderQuantity] = useState("10");
  const [lastUnitCost, setLastUnitCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    if (item) {
      setName(item.name);
      setSku(item.sku);
      setCategory(item.category);
      setUnit(item.unit);
      setLocation(item.location || "");
      setCurrentStock(String(item.current_stock));
      setReorderLevel(String(item.reorder_level));
      setReorderQuantity(String(item.reorder_quantity));
      setLastUnitCost(item.last_unit_cost !== null ? String(item.last_unit_cost) : "");
      setSupplier("");
      setReferenceNo("");
      setNotes(item.notes || "");
    } else {
      setName("");
      setSku("");
      setCategory("Stationery");
      setUnit("pcs");
      setLocation("");
      setCurrentStock("0");
      setReorderLevel("5");
      setReorderQuantity("10");
      setLastUnitCost("");
      setSupplier("");
      setReferenceNo("");
      setNotes("");
    }
  }, [open, item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const parsedCost = lastUnitCost.trim() ? Number(lastUnitCost) : null;
      if (isEditing && item) {
        await callAction(() =>
          updateConsumable(item.id, {
            name: name.trim(),
            sku: sku.trim() || undefined,
            category,
            unit,
            location: location.trim() || null,
            reorder_level: Math.max(0, Number(reorderLevel) || 0),
            reorder_quantity: Math.max(1, Number(reorderQuantity) || 1),
            last_unit_cost: parsedCost,
            notes: notes.trim() || null,
          })
        );
        toast.success("Consumable updated");
      } else {
        await callAction(() =>
          createConsumable({
            name: name.trim(),
            sku: sku.trim() || undefined,
            category,
            unit,
            location: location.trim() || null,
            current_stock: Math.max(0, Number(currentStock) || 0),
            reorder_level: Math.max(0, Number(reorderLevel) || 0),
            reorder_quantity: Math.max(1, Number(reorderQuantity) || 1),
            last_unit_cost: parsedCost,
            supplier: supplier.trim() || null,
            reference_no: referenceNo.trim() || null,
            notes: notes.trim() || null,
          })
        );
        toast.success("Consumable added to stock catalog");
      }
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save consumable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit consumable" : "Add consumable"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update SKU metadata and reorder thresholds. Use Restock, Issue, or Adjust to change stock quantities."
              : "Register a bulk supply item and optionally record its opening stock."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="con-name">Item name</Label>
              <Input
                id="con-name"
                required
                placeholder="e.g. A4 Printing Paper (80gsm)"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-sku">SKU (optional)</Label>
              <Input
                id="con-sku"
                placeholder="Auto-generated if blank"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-location">Storage location</Label>
              <Input
                id="con-location"
                placeholder="e.g. Lagos Store"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {consumableCategories.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Unit</Label>
              <Select value={unit} onValueChange={setUnit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {consumableUnits.map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-reorder-lvl">Reorder alert level</Label>
              <Input
                id="con-reorder-lvl"
                type="number"
                min={0}
                required
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-reorder-qty">Default restock qty</Label>
              <Input
                id="con-reorder-qty"
                type="number"
                min={1}
                required
                value={reorderQuantity}
                onChange={(e) => setReorderQuantity(e.target.value)}
              />
            </div>
            {!isEditing && (
              <div className="space-y-1.5">
                <Label htmlFor="con-stock">Opening stock</Label>
                <Input
                  id="con-stock"
                  type="number"
                  min={0}
                  value={currentStock}
                  onChange={(e) => setCurrentStock(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="con-cost">Unit cost (₦, optional)</Label>
              <Input
                id="con-cost"
                type="number"
                min={0}
                step="0.01"
                placeholder="0.00"
                value={lastUnitCost}
                onChange={(e) => setLastUnitCost(e.target.value)}
              />
            </div>
            {!isEditing && Number(currentStock) > 0 && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="con-supplier">Supplier (optional)</Label>
                  <Input
                    id="con-supplier"
                    placeholder="Vendor name"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="con-ref">Invoice / Receipt ref</Label>
                  <Input
                    id="con-ref"
                    placeholder="e.g. INV-2026-01"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="con-notes">Notes (optional)</Label>
            <Textarea
              id="con-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : isEditing ? "Save changes" : "Add consumable"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RestockConsumableDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: Pick<ConsumableItem, "id" | "name" | "unit" | "current_stock" | "reorder_quantity" | "last_unit_cost"> | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [quantity, setQuantity] = useState("10");
  const [unitCost, setUnitCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || !item) return;
    setQuantity(String(item.reorder_quantity || 10));
    setUnitCost(item.last_unit_cost !== null ? String(item.last_unit_cost) : "");
    setSupplier("");
    setReferenceNo("");
    setNotes("");
  }, [open, item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const qty = Number(quantity);
    if (!qty || qty < 1) {
      toast.error("Enter a restock quantity of at least 1.");
      return;
    }
    setBusy(true);
    try {
      await callAction(() =>
        restockConsumable(item.id, {
          quantity: qty,
          unit_cost: unitCost.trim() ? Number(unitCost) : null,
          supplier: supplier.trim() || null,
          reference_no: referenceNo.trim() || null,
          notes: notes.trim() || null,
        })
      );
      toast.success(`Added ${qty} ${item.unit} to ${item.name}`);
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not restock item");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restock {item?.name}</DialogTitle>
          <DialogDescription>
            Current stock: {item?.current_stock} {item?.unit}. Received stock is added immediately to the ledger.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="restock-qty">Quantity received ({item?.unit})</Label>
              <Input
                id="restock-qty"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="restock-cost">Unit cost (₦, optional)</Label>
              <Input
                id="restock-cost"
                type="number"
                min={0}
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="restock-supplier">Supplier</Label>
              <Input
                id="restock-supplier"
                placeholder="Vendor / Store"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="restock-ref">Invoice / Receipt ref</Label>
              <Input
                id="restock-ref"
                placeholder="e.g. INV-1042"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="restock-notes">Notes (optional)</Label>
            <Textarea
              id="restock-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Recording…" : "Record restock"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IssueConsumableDialog({
  open,
  onOpenChange,
  item,
  employees,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConsumableItem | null;
  employees: Employee[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [quantity, setQuantity] = useState("1");
  const [recipientId, setRecipientId] = useState("");
  const [department, setDepartment] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuantity("1");
    setRecipientId("");
    setDepartment("");
    setNotes("");
  }, [open, item?.id]);

  const handleEmployeeChange = (id: string) => {
    setRecipientId(id);
    const emp = employees.find((e) => e.id === id);
    if (emp?.department && !department.trim()) {
      setDepartment(emp.department);
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const qty = Number(quantity);
    if (!qty || qty < 1 || qty > item.current_stock) {
      toast.error(`Enter a quantity between 1 and ${item.current_stock}.`);
      return;
    }
    if (!recipientId && !department.trim()) {
      toast.error("Select a staff member or enter a department.");
      return;
    }
    setBusy(true);
    try {
      await callAction(() =>
        issueConsumable(item.id, {
          quantity: qty,
          recipient_user_id: recipientId || null,
          department: department.trim() || null,
          notes: notes.trim() || null,
        })
      );
      toast.success(`Issued ${qty} ${item.unit} of ${item.name}`);
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not issue stock");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Issue {item?.name}</DialogTitle>
          <DialogDescription>
            Available stock: {item?.current_stock} {item?.unit}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="issue-qty">Quantity to issue ({item?.unit})</Label>
            <Input
              id="issue-qty"
              type="number"
              min={1}
              max={item?.current_stock ?? 1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Staff member (optional if department is set)</Label>
            <EmployeeCombobox
              employees={employees}
              value={recipientId}
              onChange={handleEmployeeChange}
              placeholder="Choose staff member"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="issue-dept">Department</Label>
            <Input
              id="issue-dept"
              placeholder="e.g. Operations, Sales, Front Desk"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="issue-notes">Notes (optional)</Label>
            <Textarea
              id="issue-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || (item?.current_stock ?? 0) < 1}>
              {busy ? "Issuing…" : "Issue stock"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AdjustConsumableDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConsumableItem | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"adjustment" | "write_off">("adjustment");
  const [newStock, setNewStock] = useState("0");
  const [writeOffQty, setWriteOffQty] = useState("1");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || !item) return;
    setMode("adjustment");
    setNewStock(String(item.current_stock));
    setWriteOffQty("1");
    setNotes("");
  }, [open, item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    if (notes.trim().length < 3) {
      toast.error("Enter a brief reason (at least 3 characters).");
      return;
    }
    setBusy(true);
    try {
      await callAction(() =>
        mode === "adjustment"
          ? adjustConsumable(item.id, {
              type: "adjustment",
              new_stock: Math.max(0, Number(newStock) || 0),
              notes: notes.trim(),
            })
          : adjustConsumable(item.id, {
              type: "write_off",
              quantity: Math.max(1, Number(writeOffQty) || 1),
              notes: notes.trim(),
            })
      );
      toast.success("Stock balance updated");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update stock");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust / Write-off · {item?.name}</DialogTitle>
          <DialogDescription>
            Current recorded balance: {item?.current_stock} {item?.unit}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Action type</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as "adjustment" | "write_off")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="adjustment">Stock count adjustment (set new balance)</SelectItem>
                <SelectItem value="write_off">Write-off damaged / expired stock</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mode === "adjustment" ? (
            <div className="space-y-1.5">
              <Label htmlFor="adj-new-stock">Actual physical count ({item?.unit})</Label>
              <Input
                id="adj-new-stock"
                type="number"
                min={0}
                required
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="adj-writeoff">Quantity to write off ({item?.unit})</Label>
              <Input
                id="adj-writeoff"
                type="number"
                min={1}
                max={item?.current_stock ?? 1}
                required
                value={writeOffQty}
                onChange={(e) => setWriteOffQty(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="adj-notes">Reason (required)</Label>
            <Textarea
              id="adj-notes"
              rows={2}
              required
              placeholder="e.g. Monthly physical audit count or damaged in transit"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Confirm adjustment"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
