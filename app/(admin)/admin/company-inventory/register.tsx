'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import { toast } from 'sonner';
import {
  Plus,
  Download,
  Upload,
  ArrowRight,
  Package,
  Loader2,
  AlertCircle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { callAction } from '@/lib/api/action-result';
import {
  loadCompanyInventory,
  saveCompanyAsset,
  importCompanyAssets,
} from '@/lib/api/company-inventory.actions';
import { getInventoryHistory } from '@/lib/api/inventory';
import { formatInventoryHistoryNote } from '@/lib/inventory-history';
import { formatAssignmentStatus, cn } from '@/lib/utils';
import type { InventoryHistory } from '@/lib/api/inventory';
import {
  assetKinds,
  assetStates,
  type CompanyAsset,
  type CompanyAssetInput,
  type CompanyInventoryResult,
  type RegisterState,
} from '@/lib/types/company-inventory';
import { AssetPhotoField } from './asset-photo-field';
import { RegisterStats } from './register-stats';
import { RegisterFilters } from './register-filters';

const CUSTOM_KIND_VALUE = '__custom__';
const STANDARD_KINDS = new Set<string>(assetKinds);
const assignableKinds = new Set([
  'Laptop',
  'Phone',
  'Laptop charger',
  'Phone charger',
  'SIM card',
]);
const defaultAssignable = (kind?: string | null) =>
  assignableKinds.has(kind || '');

const CONDITION_OPTIONS = ['Excellent', 'Good', 'Fair', 'Poor', 'Broken'] as const;

const blank: CompanyAssetInput = {
  name: '',
  asset_kind: 'Laptop',
  brand: '',
  model: '',
  serial_number: '',
  photo_url: '',
  state: 'Storage',
  is_assignable: true,
  condition_rating: 'Good',
  condition_details: '',
  location: '',
  allocation_department: '',
  responsible_user_id: '',
  disposal_date: '',
  disposal_reason: '',
  notes: '',
};

const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Unable to complete this action. Please try again.';

function downloadCsv(rows: Record<string, unknown>[], filename: string) {
  const csv = Papa.unparse(rows, { escapeFormulae: true });
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function stateBadgeClass(state: RegisterState) {
  switch (state) {
    case 'Storage':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'Assigned':
      return 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case 'Shared':
      return 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
    case 'Repairs':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300';
    case 'Missing':
      return 'border-destructive/40 bg-destructive/10 text-destructive';
    case 'Retired':
    case 'Disposed':
    default:
      return 'border-border bg-muted text-muted-foreground';
  }
}

export function CompanyInventory({
  data,
  filters,
  employees,
  canManage = true,
}: {
  data: CompanyInventoryResult;
  filters: Record<string, string>;
  employees: { id: string; name: string }[];
  canManage?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [selected, setSelected] = useState<CompanyAsset | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CompanyAssetInput>(blank);
  const [useCustomKind, setUseCustomKind] = useState(false);
  const [history, setHistory] = useState<InventoryHistory[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  function navigate(next: Record<string, string>) {
    startTransition(() =>
      router.push(`/admin/company-inventory?${new URLSearchParams(next)}`),
    );
  }

  async function openDetails(asset: CompanyAsset) {
    setSelected(asset);
    setEditing(false);
    setHistory(null);
    setHistoryError('');
    try {
      const result = await getInventoryHistory(String(asset.id));
      setHistory(result.items);
    } catch (err) {
      setHistoryError(errorMessage(err));
    }
  }

  function edit(asset?: CompanyAsset) {
    setPhoto(null);
    setRemovePhoto(false);
    setError('');
    setSelected(asset ?? null);

    if (asset) {
      const resolvedKind = asset.asset_kind || asset.asset_type || 'Other';
      const isCustom = !STANDARD_KINDS.has(resolvedKind);
      setUseCustomKind(isCustom);
      setForm({
        ...blank,
        ...asset,
        asset_kind: resolvedKind,
        state: asset.register_state || asset.status,
        is_assignable: asset.is_assignable ?? defaultAssignable(resolvedKind),
      });
    } else {
      setUseCustomKind(false);
      setForm({ ...blank });
    }
    setEditing(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const trimmedKind = (form.asset_kind || '').trim();
    if (!trimmedKind) {
      setError('Please select or enter an asset type.');
      return;
    }

    setBusy(true);
    setError('');

    const input = Object.fromEntries(
      Object.entries({ ...form, asset_kind: trimmedKind }).map(
        ([key, value]) => [key, value === '' ? null : value],
      ),
    ) as CompanyAssetInput;

    let photoData: FormData | undefined;
    if (photo || removePhoto) {
      photoData = new FormData();
      if (photo) photoData.set('photo', photo);
      if (removePhoto) photoData.set('remove_photo', '1');
    }

    try {
      await callAction(() => saveCompanyAsset(input, selected?.id, photoData));
      toast.success(selected ? 'Asset updated' : 'Asset registered');
      setEditing(false);
      setSelected(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function exportAssets() {
    setBusy(true);
    try {
      const rows: CompanyAsset[] = [];
      let page = 1,
        pages = 1;
      do {
        const result = await callAction(() =>
          loadCompanyInventory({ ...filters, page: String(page), limit: '100' }),
        );
        rows.push(...result.items);
        pages = result.pagination.total_pages;
        page++;
      } while (page <= pages);
      downloadCsv(
        rows.map((a) => ({
          asset_tag: a.asset_tag,
          name: a.name,
          asset_kind: a.asset_kind || a.asset_type,
          brand: a.brand,
          model: a.model,
          serial_number: a.serial_number,
          state: a.register_state || a.status,
          allocated_to:
            a.assigned_to_user?.name || a.allocation_department,
          location: a.location,
          responsible_person: a.responsible_user?.name,
          condition_rating: a.condition_rating,
          condition_details: a.condition_details,
        })),
        'company-inventory.csv',
      );
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function importFile(upload: File) {
    setBusy(true);
    try {
      const parsed = Papa.parse<Record<string, string>>(await upload.text(), {
        header: true,
        skipEmptyLines: true,
      });
      if (parsed.errors.length) {
        throw new Error(
          'The CSV could not be read. Check its formatting and try again.',
        );
      }
      if (!parsed.data.length || parsed.data.length > 200) {
        throw new Error('Import between 1 and 200 assets at a time.');
      }
      const inputs = parsed.data.map((row) => ({
        ...blank,
        ...Object.fromEntries(
          Object.entries(row).filter(([key]) => key in blank),
        ),
        state: row.state || 'Storage',
      })) as CompanyAssetInput[];
      const result = await callAction(() => importCompanyAssets(inputs));
      toast.success(`${result.count} assets imported`);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (file.current) file.current.value = '';
    }
  }

  const field = (
    key: keyof CompanyAssetInput,
    label: string,
    required = false,
    type = 'text',
    placeholder?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`asset-${key}`}>{label}</Label>
      <Input
        id={`asset-${key}`}
        type={type}
        required={required}
        placeholder={placeholder}
        value={String(form[key] ?? '')}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </div>
  );

  const locked = Boolean(selected?.assigned_to || selected?.open_assignment);
  const selectedKindValue = useCustomKind
    ? CUSTOM_KIND_VALUE
    : STANDARD_KINDS.has(form.asset_kind || '')
      ? (form.asset_kind as string)
      : CUSTOM_KIND_VALUE;

  const sortBy = filters.sort_by || 'name';
  const sortDir = filters.sort_dir === 'desc' ? 'desc' : 'asc';
  const currentLimit = String(data.pagination.limit || filters.limit || '25');
  const limitNum = Number(currentLimit) || 25;
  const rangeStart =
    data.pagination.total === 0
      ? 0
      : (data.pagination.page - 1) * limitNum + 1;
  const rangeEnd = Math.min(
    data.pagination.page * limitNum,
    data.pagination.total,
  );

  function toggleSort(column: string) {
    const nextDir =
      sortBy === column && sortDir === 'asc' ? 'desc' : 'asc';
    const next: Record<string, string> = { ...filters, sort_by: column, sort_dir: nextDir };
    delete next.page;
    navigate(next);
  }

  function renderSortIcon(column: string) {
    if (sortBy !== column) {
      return <ArrowUpDown className="ml-1.5 size-3.5 text-muted-foreground/60" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="ml-1.5 size-3.5 text-foreground" />
    ) : (
      <ArrowDown className="ml-1.5 size-3.5 text-foreground" />
    );
  }

  const pageNumbers = (() => {
    const total = data.pagination.total_pages;
    const current = data.pagination.page;
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis-left' | 'ellipsis-right')[] = [1];
    if (current > 3) pages.push('ellipsis-left');
    for (
      let p = Math.max(2, current - 1);
      p <= Math.min(total - 1, current + 1);
      p++
    ) {
      pages.push(p);
    }
    if (current < total - 2) pages.push('ellipsis-right');
    pages.push(total);
    return pages;
  })();

  return (
    <div className="flex flex-1 flex-col gap-5 p-4 pt-0" aria-busy={pending}>
      {/* Page Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Company Inventory
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Track every company asset, its location, condition, and custodian.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/consumables">Consumables & stock</Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="gap-1.5">
            <Link href="/admin/inventory">
              <span>Assignments & clearance</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </Button>
          {canManage && (
            <Button size="sm" onClick={() => edit()} className="gap-1.5">
              <Plus className="size-4" />
              <span>Add asset</span>
            </Button>
          )}
        </div>
      </header>

      {/* Stats */}
      <RegisterStats
        counts={data.counts}
        activeState={filters.state}
        onChange={(state) => {
          const next = { ...filters };
          delete next.page;
          if (state) next.state = state;
          else delete next.state;
          navigate(next);
        }}
      />

      {/* Filters */}
      <RegisterFilters
        key={new URLSearchParams(filters).toString()}
        filters={filters}
        pending={pending}
        onChange={navigate}
      >
        {canManage && (
          <>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                downloadCsv(
                  [
                    {
                      name: '',
                      asset_kind: 'Fan',
                      state: 'Storage',
                      condition_rating: 'Good',
                      location: '',
                      allocation_department: '',
                      brand: '',
                      model: '',
                      serial_number: '',
                    },
                  ],
                  'inventory-import-template.csv',
                )
              }
            >
              CSV template
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => file.current?.click()}
              className="gap-1.5"
            >
              <Upload className="size-3.5" />
              <span>Import CSV</span>
            </Button>
          </>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || !data.pagination.total}
          onClick={exportAssets}
          className="gap-1.5"
        >
          <Download className="size-3.5" />
          <span>Export</span>
        </Button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="Import inventory CSV"
          onChange={(e) => {
            const upload = e.target.files?.[0];
            if (upload) void importFile(upload);
          }}
        />
      </RegisterFilters>

      {/* Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="tabular-nums">
            {data.pagination.total} matching{' '}
            {data.pagination.total === 1 ? 'asset' : 'assets'}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead
                  className="px-4"
                  aria-sort={
                    sortBy === 'name'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                  >
                    Asset
                    {renderSortIcon('name')}
                  </button>
                </TableHead>
                <TableHead
                  className="px-4"
                  aria-sort={
                    sortBy === 'asset_kind'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('asset_kind')}
                    className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                  >
                    Type
                    {renderSortIcon('asset_kind')}
                  </button>
                </TableHead>
                <TableHead
                  className="px-4"
                  aria-sort={
                    sortBy === 'status'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                  >
                    Status
                    {renderSortIcon('status')}
                  </button>
                </TableHead>
                <TableHead className="px-4">Allocated to</TableHead>
                <TableHead
                  className="px-4"
                  aria-sort={
                    sortBy === 'location'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('location')}
                    className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                  >
                    Location
                    {renderSortIcon('location')}
                  </button>
                </TableHead>
                <TableHead
                  className="px-4"
                  aria-sort={
                    sortBy === 'condition_rating'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('condition_rating')}
                    className="inline-flex items-center font-medium hover:text-foreground cursor-pointer"
                  >
                    Condition
                    {renderSortIcon('condition_rating')}
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((asset) => {
                const stateKey = asset.register_state || asset.status;
                return (
                  <TableRow
                    key={asset.id}
                    className="cursor-pointer border-t hover:bg-muted/30"
                    onClick={() => void openDetails(asset)}
                  >
                    <TableCell className="min-w-52 px-4 py-3">
                      <div className="font-medium text-foreground">
                        {asset.name}
                      </div>
                      {(asset.model || asset.serial_number) && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {[
                            asset.model || null,
                            asset.serial_number
                              ? `S/N ${asset.serial_number}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm">
                      {asset.asset_kind || asset.asset_type || 'Other'}
                    </TableCell>
                    <TableCell className="min-w-40 px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn('font-medium', stateBadgeClass(stateKey))}
                      >
                        {assetStates[stateKey]}
                      </Badge>
                      {asset.open_assignment && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatAssignmentStatus(asset.open_assignment.status)}
                          {asset.open_assignment.assignee
                            ? ` · ${asset.open_assignment.assignee.name}`
                            : ''}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="min-w-36 px-4 py-3 text-sm">
                      {asset.assigned_to_user?.name ||
                        asset.allocation_department || (
                          <span className="text-muted-foreground">—</span>
                        )}
                      {asset.responsible_user && (
                        <p className="text-xs text-muted-foreground">
                          Responsible: {asset.responsible_user.name}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm">
                      {asset.location || (
                        <span className="text-muted-foreground">
                          Not recorded
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm">
                      <span
                        className={cn(
                          ['Poor', 'Broken'].includes(asset.condition_rating) &&
                            'font-medium text-destructive',
                        )}
                      >
                        {asset.condition_rating || 'Not assessed'}
                      </span>
                      {asset.pending_condition_update?.status ===
                        'pending_staff' && (
                        <Badge
                          variant="outline"
                          className="mt-1 block w-fit text-[10px] font-normal"
                        >
                          Pending:{' '}
                          {asset.pending_condition_update.new_condition_rating}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {!data.items.length && (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Package className="size-6" />
              </div>
              <h2 className="font-semibold">
                {Object.keys(filters).length
                  ? 'No assets match these filters'
                  : 'Start your company asset register'}
              </h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                {Object.keys(filters).length
                  ? 'Try another search or clear the filters.'
                  : 'Add an asset or import existing records using the CSV template.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Pagination & Items per page */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-sm">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs text-muted-foreground tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {data.pagination.total}{' '}
            {data.pagination.total === 1 ? 'asset' : 'assets'}
          </span>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="company-inventory-page-size"
              className="text-xs text-muted-foreground font-normal"
            >
              Rows per page
            </Label>
            <Select
              value={currentLimit}
              disabled={pending}
              onValueChange={(value) => {
                const next: Record<string, string> = { ...filters, limit: value };
                delete next.page;
                navigate(next);
              }}
            >
              <SelectTrigger
                id="company-inventory-page-size"
                className="h-8 w-[76px] text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['10', '25', '50', '100'].map((size) => (
                  <SelectItem key={size} value={size}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {data.pagination.total_pages > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1 px-2.5 text-xs"
              disabled={pending || data.pagination.page <= 1}
              onClick={() =>
                navigate({ ...filters, page: String(data.pagination.page - 1) })
              }
            >
              <ChevronLeft className="size-3.5" />
              <span>Previous</span>
            </Button>

            {pageNumbers.map((entry) =>
              typeof entry === 'string' ? (
                <span
                  key={entry}
                  className="px-1.5 text-xs text-muted-foreground"
                >
                  …
                </span>
              ) : (
                <Button
                  key={entry}
                  variant={
                    entry === data.pagination.page ? 'default' : 'outline'
                  }
                  size="sm"
                  disabled={pending}
                  onClick={() => navigate({ ...filters, page: String(entry) })}
                  className="h-8 min-w-8 px-2 text-xs tabular-nums"
                >
                  {entry}
                </Button>
              ),
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1 px-2.5 text-xs"
              disabled={
                pending || data.pagination.page >= data.pagination.total_pages
              }
              onClick={() =>
                navigate({ ...filters, page: String(data.pagination.page + 1) })
              }
            >
              <span>Next</span>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Register / Edit & Details Sheet */}
      <Sheet
        open={editing || Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setEditing(false);
            setSelected(null);
          }
        }}
      >
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="border-b px-6 py-4">
            <SheetTitle>
              {editing
                ? selected
                  ? 'Edit Asset'
                  : 'Register an Asset'
                : selected?.name}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? 'Record asset identity, location, allocation, and condition.'
                : selected?.asset_tag}
            </SheetDescription>
          </SheetHeader>

          {editing ? (
            <form
              onSubmit={save}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Section 1: Asset Identity */}
                <section className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold">Asset Identity</h3>
                    <p className="text-xs text-muted-foreground">
                      Name, equipment type, and hardware identifiers.
                    </p>
                  </div>

                  {field(
                    'name',
                    'Asset Name',
                    true,
                    'text',
                    'e.g. HP ProBook 450 G9, Office Standing Fan',
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="asset-kind">Asset Type</Label>
                      <Select
                        value={selectedKindValue}
                        onValueChange={(value) => {
                          if (value === CUSTOM_KIND_VALUE) {
                            setUseCustomKind(true);
                            setForm({
                              ...form,
                              asset_kind: useCustomKind ? form.asset_kind : '',
                              is_assignable: selected
                                ? form.is_assignable
                                : false,
                            });
                          } else {
                            setUseCustomKind(false);
                            setForm({
                              ...form,
                              asset_kind: value,
                              is_assignable: selected
                                ? form.is_assignable
                                : defaultAssignable(value),
                            });
                          }
                        }}
                      >
                        <SelectTrigger id="asset-kind" className="w-full">
                          <SelectValue placeholder="Select asset type" />
                        </SelectTrigger>
                        <SelectContent>
                          {assetKinds.map((kind) => (
                            <SelectItem key={kind} value={kind}>
                              {kind}
                            </SelectItem>
                          ))}
                          <SelectItem value={CUSTOM_KIND_VALUE}>
                            Custom…
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {field(
                      'serial_number',
                      'Serial Number (optional)',
                      false,
                      'text',
                      'e.g. CND8065J47',
                    )}
                  </div>

                  {selectedKindValue === CUSTOM_KIND_VALUE && (
                    <div className="space-y-1.5">
                      <Label htmlFor="asset-kind-custom">
                        Custom Asset Type
                      </Label>
                      <Input
                        id="asset-kind-custom"
                        required
                        maxLength={60}
                        placeholder="e.g. Projector, Water Dispenser, Headset"
                        value={form.asset_kind || ''}
                        onChange={(e) =>
                          setForm({ ...form, asset_kind: e.target.value })
                        }
                      />
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    {field('brand', 'Brand', false, 'text', 'e.g. HP, Apple')}
                    {field(
                      'model',
                      'Model',
                      false,
                      'text',
                      'e.g. 250 G6, MacBook Pro',
                    )}
                  </div>

                  <label
                    htmlFor="asset-assignable"
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/20 p-3 transition-colors hover:bg-muted/40',
                      locked && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    <Checkbox
                      id="asset-assignable"
                      disabled={locked}
                      checked={Boolean(form.is_assignable)}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, is_assignable: checked === true })
                      }
                      className="mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <span className="text-sm font-medium leading-none">
                        Available in Gadget Assignments
                      </span>
                      <p className="text-xs text-muted-foreground">
                        Enable if this item can be issued to individual staff custody.
                      </p>
                    </div>
                  </label>

                  <AssetPhotoField
                    existingUrl={
                      selected?.photo_file_id
                        ? `/api/company-inventory/${selected.id}/photo?v=${selected.photo_file_id}`
                        : form.photo_url
                    }
                    disabled={busy}
                    onChange={(nextPhoto, remove) => {
                      setPhoto(nextPhoto);
                      setRemovePhoto(remove);
                    }}
                  />
                </section>

                <Separator />

                {/* Section 2: Status & Location */}
                <section className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Status, Location & Condition
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Where the asset sits and its current physical state.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="asset-state">Status</Label>
                      <Select
                        value={form.state}
                        disabled={locked}
                        onValueChange={(value) =>
                          setForm({ ...form, state: value as RegisterState })
                        }
                      >
                        <SelectTrigger id="asset-state" className="w-full">
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(assetStates)
                            .filter(
                              ([k]) => k !== 'Assigned' || selected?.assigned_to,
                            )
                            .map(([k, v]) => (
                              <SelectItem key={k} value={k}>
                                {v}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="asset-condition">Condition</Label>
                      <Select
                        value={form.condition_rating}
                        disabled={locked}
                        onValueChange={(value) =>
                          setForm({ ...form, condition_rating: value })
                        }
                      >
                        <SelectTrigger id="asset-condition" className="w-full">
                          <SelectValue placeholder="Select condition" />
                        </SelectTrigger>
                        <SelectContent>
                          {CONDITION_OPTIONS.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {locked && (
                    <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                      Allocation, status, and condition are controlled by Gadget
                      Assignments while this asset is assigned or has an open
                      workflow.
                    </p>
                  )}

                  {field(
                    'location',
                    form.state === 'Storage' ? 'Storage Location' : 'Location',
                    form.state === 'Shared',
                    'text',
                    'e.g. Lagos HQ · IT Store, Reception',
                  )}

                  {form.state === 'Shared' && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field(
                        'allocation_department',
                        'Department',
                        true,
                        'text',
                        'e.g. Operations',
                      )}
                      <div className="space-y-1.5">
                        <Label htmlFor="asset-responsible">
                          Responsible Person (optional)
                        </Label>
                        <Select
                          value={form.responsible_user_id || 'none'}
                          onValueChange={(value) =>
                            setForm({
                              ...form,
                              responsible_user_id: value === 'none' ? '' : value,
                            })
                          }
                        >
                          <SelectTrigger
                            id="asset-responsible"
                            className="w-full"
                          >
                            <SelectValue placeholder="No responsible person" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              No responsible person
                            </SelectItem>
                            {employees.map((e) => (
                              <SelectItem key={e.id} value={e.id}>
                                {e.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}

                  {['Retired', 'Disposed'].includes(form.state) && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field('disposal_date', 'Recorded Date', true, 'date')}
                      {field(
                        'disposal_reason',
                        'Reason',
                        true,
                        'text',
                        'e.g. End of life, damaged beyond repair',
                      )}
                    </div>
                  )}
                </section>

                <Separator />

                {/* Section 3: Observations & Notes */}
                <section className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="asset-observations">
                      Condition Observations
                    </Label>
                    <Textarea
                      id="asset-observations"
                      rows={2}
                      disabled={locked}
                      placeholder="Physical marks, battery health, or accessories included..."
                      value={form.condition_details || ''}
                      onChange={(e) =>
                        setForm({ ...form, condition_details: e.target.value })
                      }
                    />
                  </div>

                  {field(
                    'notes',
                    'Change Notes (optional)',
                    false,
                    'text',
                    'Optional audit note for this update',
                  )}
                </section>
              </div>

              <SheetFooter className="border-t bg-muted/20 px-6 py-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setSelected(null);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {selected ? 'Save Changes' : 'Register Asset'}
                </Button>
              </SheetFooter>
            </form>
          ) : (
            selected && (
              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                {(selected.photo_file_id || selected.photo_url) && (
                  <a
                    href={
                      selected.photo_file_id
                        ? `/api/company-inventory/${selected.id}/photo?v=${selected.photo_file_id}`
                        : selected.photo_url!
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-lg border bg-muted/20"
                  >
                    <Image
                      src={
                        selected.photo_file_id
                          ? `/api/company-inventory/${selected.id}/photo?v=${selected.photo_file_id}`
                          : selected.photo_url!
                      }
                      alt={selected.name}
                      width={480}
                      height={240}
                      unoptimized
                      className="max-h-60 w-full object-contain"
                    />
                  </a>
                )}

                <dl className="grid grid-cols-2 gap-4 text-sm">
                  {Object.entries({
                    Type: selected.asset_kind || selected.asset_type,
                    Brand: selected.brand,
                    Model: selected.model,
                    'Serial number': selected.serial_number,
                    Status:
                      assetStates[selected.register_state || selected.status],
                    'Allocated to':
                      selected.assigned_to_user?.name ||
                      selected.allocation_department,
                    Location: selected.location,
                    'Responsible person': selected.responsible_user?.name,
                    Condition: selected.condition_rating,
                    Observations: selected.condition_details,
                    'Retirement / disposal date': selected.disposal_date,
                    Reason: selected.disposal_reason,
                  }).map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="mt-1 break-words font-medium">
                        {value || (
                          <span className="font-normal text-muted-foreground">
                            Not recorded
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="flex flex-wrap gap-2">
                  {canManage && (
                    <Button onClick={() => edit(selected)}>
                      Edit / move asset
                    </Button>
                  )}
                  <Button variant="outline" asChild>
                    <Link
                      href={`/admin/inventory?tab=inventory&search=${encodeURIComponent(
                        selected.serial_number || selected.name,
                      )}`}
                    >
                      Assignments & clearance
                    </Link>
                  </Button>
                </div>

                <Separator />

                <section>
                  <h3 className="mb-3 text-sm font-semibold">Recent history</h3>
                  {historyError ? (
                    <p role="alert" className="text-sm text-destructive">
                      {historyError}
                    </p>
                  ) : history === null ? (
                    <p className="text-sm text-muted-foreground">
                      Loading history…
                    </p>
                  ) : !history.length ? (
                    <p className="text-sm text-muted-foreground">
                      No history recorded.
                    </p>
                  ) : (
                    <ol className="space-y-3">
                      {history.map((h) => (
                        <li
                          key={h.id}
                          className="rounded-lg border bg-muted/20 p-3 text-sm"
                        >
                          <p className="font-medium">
                            {h.changerName || 'Recorded change'} ·{' '}
                            {new Date(h.createdAt).toLocaleDateString()}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                            {formatInventoryHistoryNote(h.notes)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            )
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
