'use client';

import { ReactNode, useState, Children } from 'react';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface CageGroupCardProps {
  cageNumber: number;
  cageType: string;
  isSelected?: boolean;
  onCageClick?: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  headerBadge?: ReactNode;
  headerAction?: ReactNode;
}

export function CageGroupCard({
  cageNumber,
  cageType,
  isSelected = false,
  onCageClick,
  children,
  footer,
  headerBadge,
  headerAction
}: Readonly<CageGroupCardProps>) {
  const isSelectable = !!onCageClick;
  const [expanded, setExpanded] = useState(false);

  const childrenArray = Children.toArray(children);
  const hasManyChildren = childrenArray.length > 3;
  const visibleChildren = expanded ? childrenArray : childrenArray.slice(0, 3);

  return (
    <div
      className={cn(
        'group relative border shadow-sm rounded-xl p-3 sm:p-4 transition-all duration-150 flex flex-col text-left w-full min-w-0',
        (() => {
          if (isSelected) return 'border-primary-500 ring-1 ring-primary-500 bg-card shadow-sm';
          if (isSelectable) return 'border-strong bg-card hover:border-primary-400';
          return 'border-strong bg-card hover:shadow-md';
        })()
      )}
    >
      {isSelectable && onCageClick && (
        <button
          type="button"
          onClick={onCageClick}
          className="absolute inset-0 z-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-inset rounded-xl"
          aria-label={`Seleccionar jaula ${cageNumber}`}
        />
      )}

      <div className="relative flex flex-col items-center justify-center mb-3 border-b border-strong pb-3 pointer-events-none w-full min-w-0">
        <h3 className="text-base sm:text-lg font-bold text-main text-center leading-snug">
          Jaula {cageNumber}
        </h3>
        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1.5">
          <span className="px-2.5 py-0.5 bg-theme-surface border border-default text-main rounded-full text-xs font-medium capitalize whitespace-nowrap">
            {cageType}
          </span>
          {headerBadge}
          {headerAction && (
            <div className="pointer-events-auto relative z-20">
              {headerAction}
            </div>
          )}
        </div>
      </div>

      <div className={cn("flex-1 space-y-3 relative z-10 w-full min-w-0", isSelectable ? "pointer-events-none" : "pointer-events-auto")}>
        {visibleChildren}
      </div>

      {hasManyChildren && (
        <div className="mt-2 flex justify-center relative z-20 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="flex items-center gap-1 text-xs font-medium text-muted hover:text-main bg-theme-surface border border-default rounded-full px-3 py-1.5 shadow-sm transition-colors"
          >
            {expanded ? (
              <>
                <ChevronUp size={14} /> Mostrar menos
              </>
            ) : (
              <>
                <ChevronDown size={14} /> Ver {childrenArray.length - 3} más
              </>
            )}
          </button>
        </div>
      )}

      {footer && (
        <div className={cn("mt-4 pt-3 border-t border-default relative z-20", isSelectable ? "pointer-events-none" : "pointer-events-auto")}>
          {footer}
        </div>
      )}
    </div>
  );
}
