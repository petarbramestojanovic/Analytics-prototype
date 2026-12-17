import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { CARD_SURFACE, Tooltip } from '@/components/ui';

/** What every tile shares: a card surface. (A highlighted lead tile was dropped — every tile looks the same.) */
const SHELL = 'flex h-full flex-col rounded-2xl p-5';

/**
 * The visual shell shared by every KPI-style tile: label top left, an optional
 * bare `icon` top right, the value, and a small `footnote` under it. The value
 * sits at the bottom, so tiles of different label length line up in a row.
 */
export function StatTile({
  label,
  value,
  icon,
  footnote,
  className = '',
}: {
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  footnote?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(SHELL, CARD_SURFACE, className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm font-medium text-gray-500 dark:text-gray-400">{label}</div>
        {icon && (
          <span aria-hidden className="shrink-0 text-brame-teal dark:text-brame-lime">
            {icon}
          </span>
        )}
      </div>
      <div className="tnum mt-auto pt-3 font-heading text-2xl font-medium tracking-tight text-brame-dark dark:text-white">
        {value}
      </div>
      {footnote && <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{footnote}</div>}
    </div>
  );
}

/** A tile with an optional help tooltip next to the label. */
export function SummaryTile({
  label,
  value,
  hint,
  icon,
  footnote,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  footnote?: ReactNode;
  className?: string;
}) {
  return (
    <StatTile
      label={
        hint ? (
          <span className="flex items-center gap-1">
            {label}
            <Tooltip text={hint} />
          </span>
        ) : (
          label
        )
      }
      value={value}
      icon={icon}
      footnote={footnote}
      className={className}
    />
  );
}

/** Columns per tile count. A last tile that would sit alone (or short of a
 *  full row) stretches across the gap, so a row never ends half empty. */
const GRID_COLUMNS = {
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5 md:max-xl:[&>*:last-child:nth-child(3n+2)]:col-span-2',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
  7: 'grid-cols-2 md:grid-cols-4 2xl:grid-cols-7 md:max-2xl:[&>*:last-child:nth-child(4n+3)]:col-span-2',
} as const;

/** The responsive row summary tiles sit in at the top of a page. */
export function StatGrid({ columns = 4, children, className }: { columns?: keyof typeof GRID_COLUMNS; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'mb-6 grid gap-4 max-md:[&>*:last-child:nth-child(odd)]:col-span-2',
        GRID_COLUMNS[columns],
        className
      )}
    >
      {children}
    </div>
  );
}
