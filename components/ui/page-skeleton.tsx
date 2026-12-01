import { Skeleton } from "./skeleton";

export type PageSkeletonVariant = "table" | "cards" | "detail" | "form" | "dashboard";

interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
  showCards?: boolean;
  cardCount?: number;
  showFilters?: boolean;
  filterCount?: number;
  showTable?: boolean;
  rowCount?: number;
}

export function TableSkeleton({ rowCount = 5 }: { rowCount?: number }) {
  return (
    <div className="rounded-md border bg-card">
      <div className="flex h-12 items-center border-b bg-muted/50 px-4">
        <Skeleton className="h-4 w-full" />
      </div>
      {Array.from({ length: rowCount }).map((_, i) => (
        <div key={i} className="flex h-16 items-center gap-4 border-b px-4 last:border-b-0">
          <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-1/6" />
          <Skeleton className="h-4 w-1/6" />
          <Skeleton className="ml-auto h-4 w-1/12" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton({
  variant = "table",
  showCards = true,
  cardCount = 4,
  showFilters = true,
  filterCount = 3,
  showTable = true,
  rowCount = 5,
}: PageSkeletonProps) {
  if (variant === "detail") {
    return (
      <div className="flex flex-col gap-6 p-4 pt-0">
        <Skeleton className="h-4 w-28" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
        <div className="grid gap-4 rounded-xl border bg-card p-6 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-32" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 pt-0">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="space-y-5 rounded-xl border bg-card p-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-28" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "dashboard") {
    return (
      <div className="flex flex-col gap-6 p-4 pt-0">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div className="flex flex-col gap-6 p-4 pt-0">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        {showFilters && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
            <Skeleton className="h-10 flex-1 min-w-[200px]" />
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-10 w-28" />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4">
      {/* Header Skeleton */}
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-[250px]" />
        <Skeleton className="h-4 w-[400px] max-w-full" />
      </div>

      {/* Cards Skeleton */}
      {showCards && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: cardCount }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      )}

      {/* Filters Skeleton */}
      {showFilters && (
        <div className="flex flex-col items-end gap-4 rounded-lg border bg-card p-4 sm:flex-row sm:items-center">
          {Array.from({ length: filterCount }).map((_, i) => (
            <div key={i} className="grid w-full gap-2 sm:w-auto">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-10 w-full sm:w-[150px]" />
            </div>
          ))}
          <div className="ml-auto mt-auto flex items-center gap-2">
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-10 w-32" />
          </div>
        </div>
      )}

      {/* Table Skeleton */}
      {showTable && <TableSkeleton rowCount={rowCount} />}
    </div>
  );
}
