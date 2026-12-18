import { useMemo, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useSession } from '@/features/session';
import { useI18n } from '@/i18n';
import { TODAY } from '@/lib/clock';
import { cn } from '@/lib/cn';
import { fmtMetric } from '@/lib/format';
import {
  Card,
  DeleteButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';
import { FilterSelect, SectionTitle } from '@/components/page';
import type { BenchmarkCampaign } from '@/types';
import {
  BENCHMARK_METRICS,
  MIN_COMPARE_SAMPLE,
  rankBuckets,
  sliceStats,
  type BenchmarkMetric,
  type BenchmarkScope,
  type SliceDim,
} from '../lib/benchmarks';
import { useSliceDims } from '../hooks/useSliceDims';
import { bucketName, dimLabel } from '../lib/compareLabels';
import { MAX_COMPARE_CHARTS, type CompareChart } from '../lib/compareViews';

/** Buckets on the card itself (the top ones); the rest open in a modal. The
 *  KLEA average is always one more bar under them, so a card has 8 bars. */
const SHOWN = 7;

/** The dropdown is narrow, so a long metric name gets a short form there. */
const SHORT_METRIC_LABEL: Partial<Record<BenchmarkMetric, string>> = {
  engagementRate: 'cmp.charts.metricShort.engagementRate',
};

/** One bar: a name and its value over a track. The KLEA average is the same
 *  bar in a different colour instead of a marker on every other one. */
function BarRow({
  label,
  value,
  metric,
  max,
  rank,
  average = false,
}: {
  label: string;
  value: number;
  metric: BenchmarkMetric;
  max: number;
  /** Place in the ranking (1 = best); the KLEA average has none. */
  rank?: number;
  average?: boolean;
}) {
  return (
    <li>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className="tnum w-4 shrink-0 text-right text-gray-400 dark:text-gray-500">{rank}</span>
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            average
              ? 'font-medium text-brame-dark dark:text-gray-100'
              : 'text-gray-600 dark:text-gray-300',
          )}
          title={label}
        >
          {label}
        </span>
        <span className="tnum shrink-0 font-medium text-brame-dark dark:text-gray-100">
          {fmtMetric(metric, value)}
        </span>
      </div>
      <div className="ml-6 h-1.5 rounded-full bg-gray-100 dark:bg-white/10">
        <div
          className={cn(
            'h-full rounded-full',
            average ? 'bg-amber-500 dark:bg-amber-400' : 'bg-brame-teal/60 dark:bg-brame-lime/60',
          )}
          style={{ width: `${(value / max) * 100}%` }}
        />
      </div>
    </li>
  );
}

function BucketChart({
  pool,
  scope,
  chart,
  expandable,
  onChange,
  onRemove,
}: {
  pool: BenchmarkCampaign[];
  scope?: BenchmarkScope;
  chart: CompareChart;
  /** Offer the rest of the ranking in a modal ("+N more"). */
  expandable: boolean;
  onChange: (next: CompareChart) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const own = !useSession().isInternal;
  const [showAll, setShowAll] = useState(false);
  const dims = useSliceDims();
  const { metric, by } = chart;
  const ranked = useMemo(
    () => rankBuckets(pool, TODAY, by, metric, scope),
    [pool, by, metric, scope],
  );
  const brame = useMemo(
    () => sliceStats(pool, TODAY, [], undefined, scope)[metric]?.avg ?? null,
    [pool, metric, scope],
  );

  const rows = ranked.slice(0, SHOWN);
  const hidden = ranked.length - rows.length;
  const max = Math.max(brame ?? 0, ...rows.map((r) => r.avg)) || 1;
  const maxAll = Math.max(brame ?? 0, ...ranked.map((r) => r.avg)) || 1;

  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-gray-200 p-4 dark:border-white/10">
      <div className="mb-3 flex items-center gap-1.5">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <FilterSelect
            className="min-w-0"
            value={metric}
            onChange={(m) => onChange({ ...chart, metric: m as BenchmarkMetric })}
            options={BENCHMARK_METRICS.map((m) => ({
              value: m,
              label: t(SHORT_METRIC_LABEL[m] ?? `metric.${m}.label`),
            }))}
          />
          <FilterSelect
            className="min-w-0"
            value={by}
            onChange={(d) => onChange({ ...chart, by: d as SliceDim })}
            options={dims.map((d) => ({ value: d, label: dimLabel(t, d) }))}
          />
        </div>
        <DeleteButton field label={t('cmp.charts.remove')} onClick={onRemove} />
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-sm text-gray-500 dark:text-gray-400">
          {t('cmp.charts.none', { min: MIN_COMPARE_SAMPLE })}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {brame !== null && (
            <BarRow average label={t(own ? 'cmp.charts.kleaAverageOwn' : 'cmp.charts.kleaAverage')} value={brame} metric={metric} max={max} />
          )}
          {rows.map((r, i) => (
            <BarRow key={r.key} rank={i + 1} label={bucketName(t, r.label)} value={r.avg} metric={metric} max={max} />
          ))}
        </ul>
      )}

      <div className="mt-auto pt-3 text-xs text-gray-500 dark:text-gray-400">
        {expandable && hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            aria-label={t('cmp.charts.moreOpen', { count: ranked.length })}
            className="rounded font-medium text-brame-teal hover:underline dark:text-brame-lime"
          >
            {t('cmp.charts.more', { count: hidden })}
          </button>
        )}
      </div>

      {expandable && (
      <Dialog open={showAll} onOpenChange={setShowAll}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t('cmp.charts.modalTitle', {
                metric: t(`metric.${metric}.label`),
                dim: dimLabel(t, by),
              })}
            </DialogTitle>
            <DialogDescription>
              {t(own ? 'cmp.charts.modalBodyOwn' : 'cmp.charts.modalBody', { count: ranked.length })}
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2.5">
            {brame !== null && (
              <BarRow average label={t(own ? 'cmp.charts.kleaAverageOwn' : 'cmp.charts.kleaAverage')} value={brame} metric={metric} max={maxAll} />
            )}
            {ranked.map((r, i) => (
              <BarRow key={r.key} rank={i + 1} label={bucketName(t, r.label)} value={r.avg} metric={metric} max={maxAll} />
            ))}
          </ul>
        </DialogContent>
      </Dialog>
      )}
    </div>
  );
}

/** The empty slot after the last chart: click to add one. It is a grid cell
 *  like the charts, so on hover it fills exactly the space a new chart takes. */
function AddChartSlot({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onAdd}
      className="group flex min-h-48 min-w-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 p-4 text-sm text-gray-500 transition-colors hover:border-brame-teal/50 hover:bg-brame-teal/5 hover:text-brame-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brame-teal/50 dark:border-white/15 dark:text-gray-400 dark:hover:border-brame-lime/50 dark:hover:bg-brame-lime/10 dark:hover:text-brame-lime"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-current">
        <Plus size={16} />
      </span>
      {t('cmp.charts.add')}
    </button>
  );
}

/**
 * Up to MAX_COMPARE_CHARTS ranked-bucket charts in one row, each showing its top
 * SHOWN buckets plus the KLEA average as the first, differently coloured bar. Each picks its own metric and grouping. With a `scope`, the
 * ranking covers that period and those markets instead of the rolling 12 months. While there is room, an empty "Add chart"
 * slot sits after the last chart. `actions` sits in the header — the Overview
 * puts its saved-views menu there.
 */
export function CompareCharts({
  pool,
  charts,
  onChange,
  scope,
  actions,
  expandable = false,
}: {
  pool: BenchmarkCampaign[];
  charts: CompareChart[];
  onChange: (charts: CompareChart[]) => void;
  scope?: BenchmarkScope;
  actions?: ReactNode;
  /** Each chart offers its full ranking in a modal; without it, only the top. */
  expandable?: boolean;
}) {
  const { t } = useI18n();
  const dims = useSliceDims();
  // A chart by a cut this seat can't use (an agency's "by account", from the
  // default set or an older saved state) is kept but not drawn.
  const shown = charts.filter((c) => dims.includes(c.by));
  const hidden = charts.filter((c) => !dims.includes(c.by));
  const full = shown.length >= MAX_COMPARE_CHARTS;
  const update = (next: CompareChart[]) => onChange([...next, ...hidden]);

  const add = () =>
    update([...shown, { id: `c-${Date.now().toString(36)}`, metric: 'ctr', by: 'industry' }]);

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <SectionTitle>{t('cmp.charts.title')}</SectionTitle>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {shown.map((chart) => (
          <BucketChart
            key={chart.id}
            pool={pool}
            scope={scope}
            chart={chart}
            expandable={expandable}
            onChange={(next) => update(shown.map((c) => (c.id === chart.id ? next : c)))}
            onRemove={() => update(shown.filter((c) => c.id !== chart.id))}
          />
        ))}
        {!full && <AddChartSlot onAdd={add} />}
      </div>
    </Card>
  );
}
