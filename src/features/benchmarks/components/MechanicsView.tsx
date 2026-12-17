import { useMemo, type ReactNode } from 'react';
import { Layers } from 'lucide-react';
import { useI18n } from '@/i18n';
import { TODAY } from '@/lib/clock';
import { EMPTY_VALUE, fmtCompact, fmtInt, fmtMetric, fmtPct } from '@/lib/format';
import { Callout, Card, FloatingTip, Pill, ProgressBar, TipText, Tooltip } from '@/components/ui';
import { EmptyText } from '@/components/feedback';
import { IndustryPill } from '@/components/display';
import { FilterSelect, SectionTitle } from '@/components/page';
import { useSearchParamState } from '@/hooks/useSearchParamState';
import { useSortedRows } from '@/hooks/useSortedRows';
import { SortableTh, SortButton, Table, Td, Th, Tr } from '@/components/table';
import type { BenchmarkCreative } from '@/types';
import { TrendIcon } from './TrendIndicator';
import {
  BENCHMARK_METRICS,
  groupMechanics,
  MIN_COMPARE_SAMPLE,
  type BenchmarkMetric,
  type BenchmarkScope,
  type MechanicGroup,
  type Trend,
} from '../lib/benchmarks';
import { uniqueSorted } from '@/lib/collections';

const MONTH_MS = 30 * 86_400_000;

type SortCol =
  | 'mechanic'
  | 'industries'
  | 'creatives'
  | 'campaigns'
  | 'share'
  | 'demand'
  | 'impressions'
  | BenchmarkMetric;

/** A sortable header that also carries an (i) hint. The hint sits beside the
 *  sort button, never inside it, so opening it can't re-sort the column. */
function HintedSortTh({
  col,
  sort,
  onToggle,
  align,
  hint,
  children,
}: {
  col: SortCol;
  sort: { key: SortCol; desc: boolean };
  onToggle: (col: SortCol) => void;
  align?: 'left' | 'center' | 'right';
  hint: string;
  children: ReactNode;
}) {
  const direction = sort.key === col ? (sort.desc ? 'desc' : 'asc') : false;
  return (
    <Th align={align} sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}>
      <span className="inline-flex items-center gap-1">
        <SortButton direction={direction} onClick={() => onToggle(col)}>
          {children}
        </SortButton>
        <Tooltip text={hint} />
      </span>
    </Th>
  );
}

/** The industry a mechanic is booked in most, by name, for sorting. */
function topIndustry(creatives: BenchmarkCreative[]): string | null {
  const counts = new Map<string, number>();
  for (const c of creatives) counts.set(c.industry, (counts.get(c.industry) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return ranked[0]?.[0] ?? null;
}

/** Creatives started in the last three months up to the period's end against the
 *  three before — the demand signal for a mechanic, which is about how often it
 *  is booked. It reads every creative of the mechanic, not just those in the
 *  period, so a short period still has its prior three months to compare with. */
function demandTrend(starts: number[], end: string) {
  const now = new Date(end).getTime();
  const recent = starts.filter((s) => s >= now - 3 * MONTH_MS).length;
  const prior = starts.filter((s) => s >= now - 6 * MONTH_MS && s < now - 3 * MONTH_MS).length;
  const trend: Trend = recent > prior ? 'improving' : recent < prior ? 'declining' : 'stable';
  return { recent, prior, trend };
}

/** The industry a mechanic is booked in most: the lilac chip and its share of
 *  the mechanic's creatives; the tip says what that number is. */
function MechanicIndustry({ mechanic, creatives }: { mechanic: string; creatives: BenchmarkCreative[] }) {
  const { t } = useI18n();
  const counts = new Map<string, number>();
  for (const c of creatives) counts.set(c.industry, (counts.get(c.industry) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = ranked[0];
  if (!top) return <span className="text-gray-300 dark:text-gray-600">{EMPTY_VALUE}</span>;
  const share = (n: number) => fmtPct(n / creatives.length, 0);
  return (
    <FloatingTip
      focusable
      content={
        <TipText>
          {t('mechanics.industryTip.body', { industry: top[0], share: share(top[1]), count: creatives.length, mechanic })}
        </TipText>
      }
    >
      <span className="inline-flex items-center gap-1.5">
        <IndustryPill industry={top[0]} />
        <span className="tnum text-xs text-gray-500 dark:text-gray-400">{share(top[1])}</span>
      </span>
    </FloatingTip>
  );
}

/**
 * Benchmarks by game mechanic (Tap to Reveal, Matchmaker, Carousel …), KLEA
 * view only. A mechanic belongs to a creative — one size, one mechanic — and a
 * campaign can run several, so this counts and averages creatives, not
 * campaigns. The list of mechanics is whatever the data holds, so a new one
 * appears as soon as it is booked. An industry can be picked to see which
 * mechanics it books and how they perform; a narrow cut stands on few
 * creatives, so an average appears only once at least MIN_COMPARE_SAMPLE back
 * it, while how often a mechanic is booked always shows — the other use: what
 * to invest in and what to retire. The period follows the picker on the page.
 */
export function MechanicsView({
  creatives,
  scope,
  periodEnd,
}: {
  creatives: BenchmarkCreative[];
  scope?: BenchmarkScope;
  /** Last day of the period (ISO), which the demand trend counts back from. */
  periodEnd: string;
}) {
  const { t } = useI18n();
  const [industryParam, setIndustry] = useSearchParamState('industry', 'all');
  const industries = useMemo(() => uniqueSorted(creatives.map((c) => c.industry)), [creatives]);
  const industry = industries.includes(industryParam) ? industryParam : 'all';
  // Everything below reads the creatives of the picked industry only.
  const pool = useMemo(
    () => (industry === 'all' ? creatives : creatives.filter((c) => c.industry === industry)),
    [creatives, industry],
  );
  const groups = useMemo(() => groupMechanics(pool, TODAY, scope), [pool, scope]);
  // Start dates per mechanic across the whole pool, for the demand trend.
  const startsByMechanic = useMemo(() => {
    const by = new Map<string, number[]>();
    for (const c of pool) {
      if (c.mechanic) by.set(c.mechanic, [...(by.get(c.mechanic) ?? []), new Date(c.flightStart).getTime()]);
    }
    return by;
  }, [pool]);
  const totalCreatives = groups.reduce((sum, g) => sum + g.creativeCount, 0);
  const demandOf = (g: MechanicGroup) => demandTrend(startsByMechanic.get(g.mechanic) ?? [], periodEnd);
  const metricAccessors = Object.fromEntries(
    BENCHMARK_METRICS.map((m) => [
      m,
      // Only an average that is shown (enough creatives behind it) has a value to order by.
      (g: MechanicGroup) => (g.stats[m] && g.stats[m].n >= MIN_COMPARE_SAMPLE ? g.stats[m].avg : null),
    ])
  ) as Record<BenchmarkMetric, (g: MechanicGroup) => number | null>;
  // Starts as the order the data arrives in: most-booked mechanic first.
  const { sorted, sort, onToggle } = useSortedRows<MechanicGroup, SortCol>(
    groups,
    {
      mechanic: (g) => g.mechanic,
      industries: (g) => topIndustry(g.creatives),
      creatives: (g) => g.creativeCount,
      campaigns: (g) => g.campaignCount,
      share: (g) => g.creativeCount,
      demand: (g) => {
        const d = demandOf(g);
        return d.recent - d.prior;
      },
      impressions: (g) => g.impressions,
      ...metricAccessors,
    },
    { key: 'creatives', desc: true }
  );
  const top = groups[0];
  const lowDemand = groups.filter((g) => totalCreatives && g.creativeCount / totalCreatives < 0.08);

  const metricCell = (g: MechanicGroup, m: BenchmarkMetric) => {
    const stats = g.stats[m];
    if (!stats) return <span className="text-gray-300 dark:text-gray-600">{EMPTY_VALUE}</span>;
    if (stats.n < MIN_COMPARE_SAMPLE) {
      return (
        <span
          className="text-xs text-gray-400 dark:text-gray-500"
          title={t('mechanics.needs', { min: MIN_COMPARE_SAMPLE })}
        >
          {t('mechanics.thin', { n: stats.n })}
        </span>
      );
    }
    return <span className="tnum font-medium">{fmtMetric(m, stats.avg)}</span>;
  };

  return (
    <div className="space-y-5">
      <Callout>{t('mechanics.note', { min: MIN_COMPARE_SAMPLE })}</Callout>

      <Card padded={false}>
        <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
          <SectionTitle hint={t('mechanics.hint')} className="mb-0">
            <span className="inline-flex items-center gap-2">
              <Layers size={16} className="text-brame-teal" />
              {t('mechanics.title')}
            </span>
          </SectionTitle>
          <FilterSelect
            className="w-full sm:w-60"
            value={industry}
            onChange={setIndustry}
            allLabel={t('mechanics.industry.all')}
            options={industries.map((i) => ({ value: i, label: i }))}
          />
        </div>

        {top && (
          <div className="flex flex-wrap gap-x-8 gap-y-1 px-5 pb-4 text-sm text-gray-500 dark:text-gray-400">
            <span>
              {t('mechanics.mostBooked')}{' '}
              <strong className="text-brame-dark dark:text-gray-100">
                {top.mechanic} ({fmtPct(top.creativeCount / totalCreatives, 0)})
              </strong>
            </span>
            {lowDemand.length > 0 && (
              <span>
                {t('mechanics.lowDemand')}{' '}
                <strong className="text-brame-dark dark:text-gray-100">
                  {lowDemand.map((g) => g.mechanic).join(', ')}
                </strong>
              </span>
            )}
          </div>
        )}

        <Table>
          <thead>
            <tr>
              <SortableTh col="mechanic" sort={sort} onToggle={onToggle}>{t('mechanics.col.mechanic')}</SortableTh>
              {industry === 'all' && (
                <HintedSortTh col="industries" sort={sort} onToggle={onToggle} hint={t('mechanics.col.industriesHint')}>
                  {t('mechanics.col.industries')}
                </HintedSortTh>
              )}
              <SortableTh col="creatives" align="right" sort={sort} onToggle={onToggle}>{t('mechanics.col.creatives')}</SortableTh>
              <SortableTh col="campaigns" align="right" sort={sort} onToggle={onToggle}>{t('mechanics.col.campaigns')}</SortableTh>
              <SortableTh col="share" sort={sort} onToggle={onToggle}>{t('mechanics.col.share')}</SortableTh>
              <HintedSortTh col="demand" align="center" sort={sort} onToggle={onToggle} hint={t('mechanics.col.demandHint')}>
                {t('mechanics.col.demand')}
              </HintedSortTh>
              <SortableTh col="impressions" align="right" sort={sort} onToggle={onToggle}>{t('mechanics.col.impressions')}</SortableTh>
              {BENCHMARK_METRICS.map((m) => (
                <SortableTh key={m} col={m} align="center" sort={sort} onToggle={onToggle}>
                  {t(`metric.${m}.label`)}
                </SortableTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((g) => {
              const share = totalCreatives ? g.creativeCount / totalCreatives : 0;
              const demand = demandOf(g);
              return (
                <Tr key={g.mechanic}>
                  <Td className="font-medium text-brame-dark dark:text-gray-100">
                    {g.mechanic}
                    {share < 0.08 && (
                      <span className="ml-2 inline-flex align-middle">
                        <Pill tone="amber">{t('mechanics.lowDemandPill')}</Pill>
                      </span>
                    )}
                  </Td>
                  {industry === 'all' && (
                    <Td>
                      <MechanicIndustry mechanic={g.mechanic} creatives={g.creatives} />
                    </Td>
                  )}
                  <Td align="right">{fmtInt(g.creativeCount)}</Td>
                  <Td align="right">{fmtInt(g.campaignCount)}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <ProgressBar
                        value={share / (groups[0].creativeCount / totalCreatives || 1)}
                        size="sm"
                        className="w-24"
                      />
                      <span className="tnum text-xs text-gray-500 dark:text-gray-400">
                        {fmtPct(share, 0)}
                      </span>
                    </div>
                  </Td>
                  <Td align="center">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"
                      title={t('mechanics.demandTitle', {
                        recent: demand.recent,
                        prior: demand.prior,
                      })}
                    >
                      <TrendIcon trend={demand.trend} />
                      <span className="tnum">
                        {demand.recent} / {demand.prior}
                      </span>
                    </span>
                  </Td>
                  <Td align="right">{fmtCompact(g.impressions)}</Td>
                  {BENCHMARK_METRICS.map((m) => (
                    <Td key={m} align="center">
                      {metricCell(g, m)}
                    </Td>
                  ))}
                </Tr>
              );
            })}
          </tbody>
        </Table>
        {groups.length === 0 && (
          <EmptyText className="py-10">
            {t('mechanics.empty', { industry: industry === 'all' ? t('mechanics.industry.all') : industry })}
          </EmptyText>
        )}
      </Card>
    </div>
  );
}
