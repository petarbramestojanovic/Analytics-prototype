import { useI18n } from '@/i18n';
import { cn } from '@/lib/cn';
import type { ReportContent } from '../lib/reportContent';
import { COUNT_METRICS, type ReportMetric } from '../lib/reportMetrics';
import { formatReportValue, reportMetricLabel } from '../lib/reportSheets';

/** A headline count short enough for a tile — 39.2M, 812K — where the full
 *  figure (39'161'947) is wider than the tile. The tables keep the full figure,
 *  and the tile carries it as its tooltip. */
function tileValue(metric: ReportMetric, value: number | null): string {
  if (value == null || !COUNT_METRICS.includes(metric)) return formatReportValue(metric, value);
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}K`;
  return formatReportValue(metric, value);
}

/** The headline figures as tiles. Drawn on white like the rest of the
 *  preview — it shows what a recipient sees, not part of the dashboard. */
export function ReportKpiTiles({
  content,
  large = false,
}: {
  content: ReportContent;
  /** Bigger numbers, for the PDF's first page. */
  large?: boolean;
}) {
  const { t } = useI18n();
  return (
    // Tiles share the row equally and grow into the last row's free space, so
    // three metrics fill the width instead of leaving a gap on the right.
    <div className="flex flex-wrap gap-3">
      {content.metrics.map((m) => (
        <div
          key={m}
          title={formatReportValue(m, content.summary[m])}
          // The label may take two lines; the figure always sits at the bottom,
          // so the numbers in a row line up.
          className="flex min-w-[7rem] flex-1 basis-[calc(25%-0.75rem)] flex-col justify-between gap-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5"
        >
          <div className="text-xs font-medium uppercase leading-tight tracking-wide text-gray-500">
            {reportMetricLabel(t, m)}
          </div>
          <div
            className={cn(
              'tnum whitespace-nowrap font-medium text-gray-900',
              large ? 'text-xl' : 'text-lg',
            )}
          >
            {tileValue(m, content.summary[m])}
          </div>
        </div>
      ))}
    </div>
  );
}
