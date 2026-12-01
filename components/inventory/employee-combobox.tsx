"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Employee } from "@/lib/api/employees";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface EmployeeComboboxProps {
  employees: Employee[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  includeInactive?: boolean;
}

export function EmployeeCombobox({
  employees,
  value,
  onChange,
  placeholder = "Select staff member",
  disabled = false,
  includeInactive = false,
}: EmployeeComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const sortedEmployees = useMemo(() => {
    const base = includeInactive
      ? employees
      : employees.filter((e) => !e.status || e.status === "Active");
    return [...base].sort(
      (a, b) =>
        Number(b.status === "Active") - Number(a.status === "Active") ||
        `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
    );
  }, [employees, includeInactive]);

  const selected = useMemo(
    () => employees.find((e) => e.id === value) ?? null,
    [employees, value]
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return sortedEmployees;
    return sortedEmployees.filter((e) =>
      `${e.firstName} ${e.lastName} ${e.staff_id ?? ""} ${e.department ?? ""}`
        .toLowerCase()
        .includes(term)
    );
  }, [sortedEmployees, query]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">
            {selected
              ? `${selected.firstName} ${selected.lastName}${selected.department ? ` (${selected.department})` : ""}`
              : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0" align="start">
        <div className="flex items-center border-b px-3 py-2">
          <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, staff ID, or department..."
            className="h-8 border-0 p-0 text-sm shadow-none focus-visible:ring-0"
          />
        </div>
        <div className="max-h-60 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No matching staff found.
            </p>
          ) : (
            filtered.map((employee) => {
              const isSelected = employee.id === value;
              return (
                <button
                  key={employee.id}
                  type="button"
                  onClick={() => {
                    onChange(employee.id);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground",
                    isSelected && "bg-accent text-accent-foreground"
                  )}
                >
                  <Check
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isSelected ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {employee.firstName} {employee.lastName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[employee.staff_id, employee.department].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
