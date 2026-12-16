'use client';

import { useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { assetKinds, assetStates } from '@/lib/types/company-inventory';

export function RegisterFilters({
  filters,
  pending,
  onChange,
  children,
}: {
  filters: Record<string, string>;
  pending: boolean;
  onChange: (filters: Record<string, string>) => void;
  children: ReactNode;
}) {
  const [search, setSearch] = useState(filters.search || '');
  const [location, setLocation] = useState(filters.location || '');
  const [department, setDepartment] = useState(
    filters.allocation_department || '',
  );
  const [moreOpen, setMoreOpen] = useState(false);

  function apply(key?: string, value?: string) {
    const next: Record<string, string> = {
      ...filters,
      search: search.trim(),
      location: location.trim(),
      allocation_department: department.trim(),
    };
    delete next.page;
    if (key) next[key] = value === 'all' ? '' : value || '';
    onChange(Object.fromEntries(Object.entries(next).filter(([, v]) => v)));
  }

  function clearKey(key: string) {
    const next = { ...filters };
    delete next.page;
    delete next[key];
    if (key === 'location') setLocation('');
    if (key === 'allocation_department') setDepartment('');
    if (key === 'search') setSearch('');
    onChange(next);
  }

  const extraFilterCount =
    Number(Boolean(filters.location)) +
    Number(Boolean(filters.allocation_department));
  const hasActiveFilters = Object.keys(filters).some((key) => key !== 'page');

  return (
    <form
      className="space-y-3 rounded-xl border bg-card p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      {/* Primary row: Search + More Filters + Actions */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search assets, tags, people, or locations…"
              aria-label="Search inventory"
              className="h-9 pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch('');
                  if (filters.search) clearKey('search');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={pending}
            className="h-9 shrink-0"
          >
            Search
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {children}
        </div>
      </div>

      {/* Secondary row: Inline dropdowns + Location/Department popover */}
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <Select
          value={filters.state || 'all'}
          disabled={pending}
          onValueChange={(value) => apply('state', value)}
        >
          <SelectTrigger aria-label="Filter by status" className="h-9 w-[155px]">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(assetStates).map(([value, text]) => (
              <SelectItem key={value} value={value}>
                {text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.asset_kind || 'all'}
          disabled={pending}
          onValueChange={(value) => apply('asset_kind', value)}
        >
          <SelectTrigger aria-label="Filter by type" className="h-9 w-[155px]">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {assetKinds.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {kind}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.condition_rating || 'all'}
          disabled={pending}
          onValueChange={(value) => apply('condition_rating', value)}
        >
          <SelectTrigger
            aria-label="Filter by condition"
            className="h-9 w-[155px]"
          >
            <SelectValue placeholder="All conditions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All conditions</SelectItem>
            {['Excellent', 'Good', 'Fair', 'Poor', 'Broken'].map(
              (condition) => (
                <SelectItem key={condition} value={condition}>
                  {condition}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>

        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
            >
              <SlidersHorizontal className="size-3.5" />
              <span>
                Location & Dept
                {extraFilterCount > 0 ? ` (${extraFilterCount})` : ''}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 space-y-3 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="filter-location" className="text-xs font-medium">
                Location
              </Label>
              <Input
                id="filter-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Lagos HQ, IT Store"
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="filter-department"
                className="text-xs font-medium"
              >
                Department
              </Label>
              <Input
                id="filter-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Operations, HR"
                className="h-9"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLocation('');
                  setDepartment('');
                  const next = { ...filters };
                  delete next.page;
                  delete next.location;
                  delete next.allocation_department;
                  onChange(next);
                  setMoreOpen(false);
                }}
              >
                Clear
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => {
                  apply();
                  setMoreOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {filters.location && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => clearKey('location')}
          >
            <span>Location: {filters.location}</span>
            <X className="size-3" />
          </Button>
        )}

        {filters.allocation_department && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => clearKey('allocation_department')}
          >
            <span>Dept: {filters.allocation_department}</span>
            <X className="size-3" />
          </Button>
        )}

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setSearch('');
              setLocation('');
              setDepartment('');
              onChange({});
            }}
            className="h-9 gap-1 px-2.5 text-muted-foreground"
          >
            <X className="size-3.5" />
            <span>Reset</span>
          </Button>
        )}
      </div>
    </form>
  );
}
