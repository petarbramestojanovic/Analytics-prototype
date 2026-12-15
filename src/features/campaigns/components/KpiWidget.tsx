import type { ReactNode } from 'react';
import { StatTile } from '@/components/display';
import { Tooltip } from '@/components/ui';

/**
 * A headline number on a campaign's source view: a StatTile whose help tooltip
 * is hidden on a phone — hover help does nothing on touch, and it crowds the
 * icon.
 */
export function KpiWidget({
  label,
  help,
  value,
  icon,
  footnote,
}: {
  label: string;
  help?: string;
  value: ReactNode;
  icon?: ReactNode;
  footnote?: string;
}) {
  return (
    <StatTile
      label={
        <span className="flex items-center gap-1.5">
          {label}
          {help && (
            <span className="hidden sm:inline-flex">
              <Tooltip text={help} />
            </span>
          )}
        </span>
      }
      value={value}
      icon={icon}
      footnote={footnote}
    />
  );
}
