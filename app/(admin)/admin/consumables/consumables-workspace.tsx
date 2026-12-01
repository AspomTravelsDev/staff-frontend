"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { toast } from "sonner";
import { callAction } from "@/lib/api/action-result";
import { updateConsumable } from "@/lib/api/consumables.actions";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  Download,
  History,
  MoreHorizontal,
  PackageMinus,
  PackagePlus,
  Plus,
  Search,
  Wallet,
  X,
} from "lucide-react";
import type { Employee } from "@/lib/api/employees";
import {
  consumableCategories,
  type ConsumableItem,
  type ConsumableMovementsResult,
  type ConsumablesResult,
} from "@/lib/types/consumables";
import { exportToCSV } from "@/lib/utils/export";
import { StatsCard } from "@/components/stats-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AdjustConsumableDialog,
  ConsumableFormDialog,
  IssueConsumableDialog,
  RestockConsumableDialog,
} from "./consumables-dialogs";

interface ConsumablesWorkspaceProps {
  catalog: ConsumablesResult;
  movements: ConsumableMovementsResult;
  filters: Record<string, string>;
  movementFilters: Record<string, string>;
  initialTab: "catalog" | "ledger";
  employees: Employee[];
  canManage: boolean;
}

export function ConsumablesWorkspace({
  catalog,
  movements,
  filters,
  movementFilters,
  initialTab,
  employees,
  canManage,
}: ConsumablesWorkspaceProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"catalog" | "ledger">(initialTab);
  const [search, setSearch] = useState(filters.search || "");
  const [movementSearch, setMovementSearch] = useState(movementFilters.search || "");

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ConsumableItem | null>(null);
  const [restockItem, setRestockItem] = useState<
    | Pick<
        ConsumableItem,
        "id" | "name" | "unit" | "current_stock" | "reorder_quantity" | "last_unit_cost"
      >
    | null
  >(null);
  const [issueItem, setIssueItem] = useState<ConsumableItem | null>(null);
  const [adjustItem, setAdjustItem] = useState<ConsumableItem | null>(null);

  useEffect(() => {
    setSearch(filters.search || "");
  }, [filters.search]);

  useEffect(() => {
    setMovementSearch(movementFilters.search || "");
  }, [movementFilters.search]);

  const navigate = (next: Record<string, string>, tab = activeTab) => {
    const params = new URLSearchParams(next);
    if (tab === "ledger") params.set("tab", "ledger");
    else params.delete("tab");
    startTransition(() => {
      const qs = params.toString();
      router.push(qs ? `/admin/consumables?${qs}` : "/admin/consumables");
    });
  };

  const withMovementParams = (base: Record<string, string>) => {
    const next = { ...base };
    if (movementFilters.type) next.movement_type = movementFilters.type;
    if (movementFilters.search) next.movement_search = movementFilters.search;
    if (movementFilters.consumable_item_id) next.movement_item_id = movementFilters.consumable_item_id;
    return next;
  };

  const updateCatalogFilter = (key: string, value: string) => {
    const next = withMovementParams(filters);
    if (value && value !== "all") next[key] = value;
    else delete next[key];
    delete next.page;
    navigate(next, "catalog");
  };

  const updateMovementFilter = (key: string, value: string) => {
    const next = withMovementParams(filters);
    if (value && value !== "all") next[key] = value;
    else delete next[key];
    delete next.movement_page;
    navigate(next, "ledger");
  };

  const openItemHistory = (item: ConsumableItem) => {
    setActiveTab("ledger");
    const next = withMovementParams(filters);
    next.movement_item_id = String(item.id);
    delete next.movement_page;
    navigate(next, "ledger");
  };

  const toggleArchive = async (item: ConsumableItem) => {
    try {
      await callAction(() => updateConsumable(item.id, { is_active: !item.is_active }));
      toast.success(item.is_active ? `${item.name} archived` : `${item.name} reactivated`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update item status");
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== (filters.search || "").trim()) {
        updateCatalogFilter("search", search.trim());
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (movementSearch.trim() !== (movementFilters.search || "").trim()) {
        updateMovementFilter("movement_search", movementSearch.trim());
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movementSearch]);

  const stockBadge = (item: ConsumableItem) => {
    if (item.current_stock <= 0) {
      return <Badge variant="destructive">Out of stock</Badge>;
    }
    if (item.current_stock <= item.reorder_level) {
      return (
        <Badge
          variant="outline"
          className="border-amber-500/50 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          Low stock
        </Badge>
      );
    }
    return <Badge variant="secondary">In stock</Badge>;
  };

  const movementBadge = (type: string) => {
    switch (type) {
      case "restock":
        return <Badge variant="secondary">Restock</Badge>;
      case "issue":
        return <Badge variant="outline">Issued</Badge>;
      case "write_off":
        return <Badge variant="destructive">Write-off</Badge>;
      default:
        return <Badge variant="outline">Adjustment</Badge>;
    }
  };

  const hasCatalogFilters = Boolean(
    filters.search ||
      (filters.category && filters.category !== "all") ||
      (filters.stock_status && filters.stock_status !== "all") ||
      filters.include_inactive === "1"
  );

  const filteredItemName = movementFilters.consumable_item_id
    ? catalog.items.find((i) => String(i.id) === movementFilters.consumable_item_id)?.name ||
      movements.items[0]?.item?.name ||
      `Item #${movementFilters.consumable_item_id}`
    : null;

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 pt-0" aria-busy={pending}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Consumables &amp; Stock</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track bulk office supplies, issue stock to teams, and log restocks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/company-inventory">Company Inventory</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/inventory">Gadget Assignments</Link>
          </Button>
          {canManage && (
            <Button
              onClick={() => {
                setEditingItem(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add consumable
            </Button>
          )}
        </div>
      </header>

      {catalog.counts.needs_restock > 0 && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div>
                <p className="font-semibold text-amber-950 dark:text-amber-200">
                  {catalog.counts.needs_restock}{" "}
                  {catalog.counts.needs_restock === 1 ? "item needs" : "items need"} restocking
                </p>
                <p className="text-xs text-amber-900/80 dark:text-amber-300/80">
                  {catalog.counts.out_of_stock} out of stock · {catalog.counts.low_stock} at or
                  below reorder level
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => updateCatalogFilter("stock_status", "needs_restock")}
            >
              Filter low stock
            </Button>
          </div>
          {catalog.low_stock_items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {catalog.low_stock_items.slice(0, 6).map((low) => (
                <div
                  key={low.id}
                  className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1 text-xs"
                >
                  <span className="font-medium">{low.name}</span>
                  <span
                    className={
                      low.current_stock <= 0
                        ? "font-semibold text-destructive"
                        : "text-amber-700 dark:text-amber-400"
                    }
                  >
                    {low.current_stock} {low.unit} left
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      className="font-medium text-primary underline-offset-2 hover:underline"
                      onClick={() => setRestockItem(low)}
                    >
                      Restock
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <StatsCard
          title="Total SKUs"
          icon={Boxes}
          value={catalog.counts.total}
          description="Active consumable items"
          onClick={() => updateCatalogFilter("stock_status", "all")}
          active={!filters.stock_status || filters.stock_status === "all"}
          iconClassName="text-blue-600"
        />
        <StatsCard
          title="Low Stock"
          icon={AlertTriangle}
          value={catalog.counts.low_stock}
          description="At or below reorder level"
          onClick={() => updateCatalogFilter("stock_status", "low")}
          active={filters.stock_status === "low"}
          iconClassName="text-amber-600"
        />
        <StatsCard
          title="Out of Stock"
          icon={PackageMinus}
          value={catalog.counts.out_of_stock}
          description="Requires immediate restock"
          onClick={() => updateCatalogFilter("stock_status", "out")}
          active={filters.stock_status === "out"}
          iconClassName="text-red-600"
        />
        <StatsCard
          title="Monthly Restock Spend"
          icon={Wallet}
          value={`₦${catalog.monthly_restock_spend.toLocaleString()}`}
          description="Recorded restocks this month"
          iconClassName="text-emerald-600"
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          const nextTab = v === "ledger" ? "ledger" : "catalog";
          setActiveTab(nextTab);
          if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            if (nextTab === "ledger") params.set("tab", "ledger");
            else params.delete("tab");
            const qs = params.toString();
            window.history.replaceState(
              null,
              "",
              qs ? `/admin/consumables?${qs}` : "/admin/consumables"
            );
          }
        }}
        className="w-full space-y-4"
      >
        <TabsList className="grid w-full grid-cols-2 sm:max-w-md">
          <TabsTrigger value="catalog" className="flex items-center gap-2">
            <Boxes className="h-4 w-4" />
            <span>Stock Catalog</span>
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
              {catalog.pagination.total}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="ledger" className="flex items-center gap-2">
            <History className="h-4 w-4" />
            <span>Movement Ledger</span>
            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
              {movements.pagination.total}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search consumables"
                placeholder="Search by item name, SKU, category, or location..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={filters.category || "all"}
                onValueChange={(v) => updateCatalogFilter("category", v)}
              >
                <SelectTrigger className="w-[155px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {consumableCategories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={filters.stock_status || "all"}
                onValueChange={(v) => updateCatalogFilter("stock_status", v)}
              >
                <SelectTrigger className="w-[165px]">
                  <SelectValue placeholder="Stock status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stock Levels</SelectItem>
                  <SelectItem value="needs_restock">Low &amp; Out of Stock</SelectItem>
                  <SelectItem value="low">Low Stock Only</SelectItem>
                  <SelectItem value="out">Out of Stock</SelectItem>
                  <SelectItem value="in_stock">Healthy Stock</SelectItem>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant={filters.include_inactive === "1" ? "secondary" : "outline"}
                size="sm"
                className="h-9"
                onClick={() =>
                  updateCatalogFilter(
                    "include_inactive",
                    filters.include_inactive === "1" ? "" : "1"
                  )
                }
              >
                {filters.include_inactive === "1" ? "Showing archived" : "Show archived"}
              </Button>

              {hasCatalogFilters && (
                <Button
                  variant="ghost"
                  className="h-9 px-2.5"
                  onClick={() => {
                    setSearch("");
                    navigate({}, "catalog");
                  }}
                >
                  Reset <X className="ml-1.5 h-4 w-4" />
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                className="h-9"
                disabled={!catalog.items.length}
                onClick={() =>
                  exportToCSV(
                    catalog.items,
                    [
                      { header: "SKU", key: (i) => i.sku },
                      { header: "Item", key: (i) => i.name },
                      { header: "Category", key: (i) => i.category },
                      { header: "Location", key: (i) => i.location || "-" },
                      { header: "Current Stock", key: (i) => i.current_stock },
                      { header: "Unit", key: (i) => i.unit },
                      { header: "Reorder Level", key: (i) => i.reorder_level },
                      { header: "Reorder Qty", key: (i) => i.reorder_quantity },
                      { header: "Last Unit Cost", key: (i) => i.last_unit_cost ?? "" },
                    ],
                    `Consumables_Stock_${format(new Date(), "yyyy-MM-dd")}`
                  )
                }
              >
                <Download className="mr-1.5 h-4 w-4" /> Export CSV
              </Button>
            </div>
          </div>

          <div className="rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item / SKU</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="hidden md:table-cell">Location</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Last Unit Cost</TableHead>
                  {canManage && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {catalog.items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 7 : 6}
                      className="h-24 text-center text-muted-foreground"
                    >
                      No consumables match your search or filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  catalog.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => openItemHistory(item)}
                          className="text-left font-medium underline-offset-4 hover:underline"
                        >
                          {item.name}
                        </button>
                        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                          <span>{item.sku}</span>
                          {!item.is_active && (
                            <Badge variant="outline" className="font-sans text-[10px]">
                              Archived
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{item.category}</TableCell>
                      <TableCell className="hidden md:table-cell text-muted-foreground">
                        {item.location || "—"}
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold tabular-nums">
                          {item.current_stock} {item.unit}
                        </span>
                        <div className="text-xs text-muted-foreground">
                          Reorder at {item.reorder_level} {item.unit}
                        </div>
                      </TableCell>
                      <TableCell>{stockBadge(item)}</TableCell>
                      <TableCell className="hidden lg:table-cell tabular-nums text-muted-foreground">
                        {item.last_unit_cost !== null
                          ? `₦${item.last_unit_cost.toLocaleString()}`
                          : "—"}
                      </TableCell>
                      {canManage && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setRestockItem(item)}
                            >
                              <PackagePlus className="mr-1 h-3.5 w-3.5" /> Restock
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={item.current_stock <= 0}
                              onClick={() => setIssueItem(item)}
                            >
                              Issue
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                  <span className="sr-only">Actions for {item.name}</span>
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openItemHistory(item)}>
                                  View movement history
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    setEditingItem(item);
                                    setFormOpen(true);
                                  }}
                                >
                                  Edit item &amp; thresholds
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setAdjustItem(item)}>
                                  Adjust / Write-off stock
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => toggleArchive(item)}>
                                  {item.is_active ? "Archive item" : "Reactivate item"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {catalog.pagination.total_pages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {catalog.pagination.page} of {catalog.pagination.total_pages} (
                {catalog.pagination.total} items)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || catalog.pagination.page <= 1}
                  onClick={() =>
                    navigate({ ...filters, page: String(catalog.pagination.page - 1) }, "catalog")
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || catalog.pagination.page >= catalog.pagination.total_pages}
                  onClick={() =>
                    navigate({ ...filters, page: String(catalog.pagination.page + 1) }, "catalog")
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="ledger" className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search stock movements"
                placeholder="Search item, SKU, recipient, supplier, or invoice ref..."
                className="pl-9"
                value={movementSearch}
                onChange={(e) => setMovementSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={movementFilters.type || "all"}
                onValueChange={(v) => updateMovementFilter("movement_type", v)}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Movement type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Movements</SelectItem>
                  <SelectItem value="restock">Restocks</SelectItem>
                  <SelectItem value="issue">Issues</SelectItem>
                  <SelectItem value="adjustment">Adjustments</SelectItem>
                  <SelectItem value="write_off">Write-offs</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                className="h-9"
                disabled={!movements.items.length}
                onClick={() =>
                  exportToCSV(
                    movements.items,
                    [
                      { header: "Date", key: (m) => format(new Date(m.created_at), "yyyy-MM-dd HH:mm") },
                      { header: "SKU", key: (m) => m.item?.sku || "" },
                      { header: "Item", key: (m) => m.item?.name || "" },
                      { header: "Type", key: (m) => m.type },
                      { header: "Change", key: (m) => m.quantity_delta },
                      { header: "Balance After", key: (m) => m.balance_after },
                      {
                        header: "Recipient / Supplier",
                        key: (m) =>
                          m.recipient?.name || m.department || m.supplier || m.reference_no || "-",
                      },
                      { header: "Recorded By", key: (m) => m.performer?.name || "-" },
                      { header: "Notes", key: (m) => m.notes || "" },
                    ],
                    `Consumable_Movements_${format(new Date(), "yyyy-MM-dd")}`
                  )
                }
              >
                <Download className="mr-1.5 h-4 w-4" /> Export Ledger
              </Button>
            </div>
          </div>

          {filteredItemName && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Filtered to item:</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 text-xs"
                onClick={() => updateMovementFilter("movement_item_id", "")}
              >
                {filteredItemName} <X className="ml-1.5 h-3 w-3" />
              </Button>
            </div>
          )}

          <div className="rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead className="hidden md:table-cell">Recipient / Source</TableHead>
                  <TableHead className="hidden lg:table-cell">Recorded By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      No stock movements recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  movements.items.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {format(new Date(m.created_at), "MMM d, yyyy HH:mm")}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{m.item?.name || "Item"}</div>
                        <div className="text-xs font-mono text-muted-foreground">
                          {m.item?.sku}
                        </div>
                      </TableCell>
                      <TableCell>{movementBadge(m.type)}</TableCell>
                      <TableCell className="tabular-nums font-medium">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            m.quantity_delta > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                          }`}
                        >
                          {m.quantity_delta > 0 ? (
                            <ArrowUpCircle className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownCircle className="h-3.5 w-3.5" />
                          )}
                          {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}{" "}
                          {m.item?.unit}
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {m.balance_after} {m.item?.unit}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm">
                        <div>
                          {m.recipient?.name ||
                            m.department ||
                            m.supplier ||
                            m.reference_no ||
                            "—"}
                        </div>
                        {m.notes && (
                          <p className="max-w-xs truncate text-xs text-muted-foreground">
                            {m.notes}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {m.performer?.name || "System"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {movements.pagination.total_pages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {movements.pagination.page} of {movements.pagination.total_pages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || movements.pagination.page <= 1}
                  onClick={() =>
                    updateMovementFilter("movement_page", String(movements.pagination.page - 1))
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending || movements.pagination.page >= movements.pagination.total_pages}
                  onClick={() =>
                    updateMovementFilter("movement_page", String(movements.pagination.page + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ConsumableFormDialog open={formOpen} onOpenChange={setFormOpen} item={editingItem} />
      <RestockConsumableDialog
        open={Boolean(restockItem)}
        onOpenChange={(v) => !v && setRestockItem(null)}
        item={restockItem}
      />
      <IssueConsumableDialog
        open={Boolean(issueItem)}
        onOpenChange={(v) => !v && setIssueItem(null)}
        item={issueItem}
        employees={employees}
      />
      <AdjustConsumableDialog
        open={Boolean(adjustItem)}
        onOpenChange={(v) => !v && setAdjustItem(null)}
        item={adjustItem}
      />
    </div>
  );
}
