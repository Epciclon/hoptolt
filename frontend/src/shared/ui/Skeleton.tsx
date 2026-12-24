'use client';

import { cn } from '@/lib/utils';

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: Readonly<SkeletonProps>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-700/60',
        className
      )}
    />
  );
}

export function CatalogGridSkeleton({ count = 8 }: Readonly<{ count?: number }>) {
  const keys = Array.from({ length: count }, (_, idx) => `catalog-skeleton-${idx}`);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
      {keys.map((key) => (
        <div
          key={key}
          className="rounded-2xl border border-default bg-card overflow-hidden flex flex-col"
        >
          <Skeleton className="h-48 sm:h-52 w-full rounded-none" />
          <div className="p-4 space-y-2.5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-8 flex-1 rounded-xl" />
              <Skeleton className="h-8 w-8 rounded-xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableRowsSkeleton({ rows = 6, cols = 5 }: Readonly<{ rows?: number; cols?: number }>) {
  const rowKeys = Array.from({ length: rows }, (_, idx) => `table-row-skeleton-${idx}`);
  const colKeys = Array.from({ length: cols }, (_, idx) => `table-col-skeleton-${idx}`);
  return (
    <div className="w-full overflow-hidden rounded-xl border border-default bg-card">
      <div className="divide-y divide-default">
        {rowKeys.map((rowKey) => (
          <div key={rowKey} className="flex items-center gap-4 px-4 py-3.5">
            {colKeys.map((colKey) => (
              <Skeleton key={`${rowKey}-${colKey}`} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function KpiCardsSkeleton({ count = 5 }: Readonly<{ count?: number }>) {
  const keys = Array.from({ length: count }, (_, idx) => `kpi-skeleton-${idx}`);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      {keys.map((key) => (
        <div key={key} className="rounded-2xl border border-default bg-card p-5 space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}
