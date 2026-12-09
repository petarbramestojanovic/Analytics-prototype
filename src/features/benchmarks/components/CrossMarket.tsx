import { useMemo } from 'react';
import { useI18n } from '@/i18n';
import { TODAY } from '@/lib/clock';
import { cn } from '@/lib/cn';
import { EMPTY_VALUE, fmtCompact, fmtMetric } from '@/lib/format';
import { useIsTablet } from '@/hooks/useMediaQuery';
import { Card } from '@/components/ui';
import { FilterSelect, SectionTitle } from '@/components/page';
import type { BenchmarkCampaign } from '@/types';
import {
  MIN_COMPARE_SAMPLE,
  marketSplit,
  meetsSample,
  type MarketSplitRow,
  type Stats,
} from '../lib/benchmarks';
import type { CrossMarketConfig, CrossMetric } from '../lib/compareViews';

type MetricKey = CrossMetric;

interface MetricDef {
  key: MetricKey;
  stats: (r: Pick<MarketSplitRow, 'stats' | 'clicks'>) => Stats | null;
  format: (avg: number) => string;
}

const METRICS: MetricDef[] = [
  { key: 'ctr', stats: (r) => r.stats.ctr, format: (v) => fmtMetric('ctr', v) },
  {
    key: 'engagementRate',
    stats: (r) => r.stats.engagementRate,
    format: (v) => fmtMetric('engagementRate', v),
  },
  { key: 'clicks', stats: (r) => r.clicks, format: (v) => fmtCompact(Math.round(v)) },
  {
    key: 'viewability',
    stats: (r) => r.stats.viewability,
    format: (v) => fmtMetric('viewability', v),
  },
];

const metricLabelKey = (k: MetricKey) =>
  k === 'clicks' ? 'metric.ctaClicks.label' : `metric.${k}.label`;

/** The industry whose CTR clears the sample floor in the most markets (then the
 *  most campaigns), and those markets — a comparison that reads straight away. */
function startingPoint(pool: BenchmarkCampaign[]): { industry: string; markets: string[] } {
  const options = [...new Set(pool.map((c) => c.industry))].map((industry) => {
    const rows = marketSplit(pool, TODAY, [industry]).rows;
    const byCount = [...rows].sort((x, y) => y.campaigns - x.campaigns);
    const solid = byCount.filter((r) => meetsSample(r.stats.ctr));
    // Thin markets fill the remaining slots, so two countries are always shown.
    const fill = byCount.filter((r) => !solid.includes(r));
    return {
      industry,
      solid: solid.map((r) => r.market),
      ordered: [...solid, ...fill].map((r) => r.market),
      total: rows.reduce((n, r) => n + r.campaigns, 0),
    };
  });
  options.sort(
    (x, y) =>
      y.solid.length - x.solid.length || y.total - x.total || x.industry.localeCompare(y.industry),
  );
  const best = options[0];
  return { industry: best?.industry ?? '', markets: (best?.ordered ?? []).slice(0, 2) };
}

const signed = (n: number, text: string) =>
  Number(text) === 0 ? text : `${n < 0 ? '−' : '+'}${text}`;

/** How a market differs from the base, in brackets: percentage points for a
 *  rate, a plain count for clicks. Green above the base, red below — higher is
 *  better for every metric here. */
function Delta({ diff, isCount }: { diff: number; isCount: boolean }) {
  const text = isCount
    ? signed(diff, fmtCompact(Math.abs(Math.round(diff))))
    : `${signed(diff, (Math.abs(diff) * 100).toFixed(2))} pp`;
  // A difference that rounds to nothing is neither better nor worse.
  const level = /^[+−]/.test(text) ? (diff >= 0 ? 'up' : 'down') : 'same';
  return (
    <span
      className={cn(
        'tnum ml-1.5 whitespace-nowrap text-xs font-medium',
        level === 'up' && 'text-green-600 dark:text-green-400',
        level === 'down' && 'text-red-600 dark:text-red-400',
        level === 'same' && 'text-gray-500 dark:text-gray-400',
      )}
    >
      ({text})
    </span>
  );
}

function BaseBadge() {
  const { t } = useI18n();
  return (
    <span className="rounded bg-brame-teal/15 px-1.5 py-0.5 text-xs font-medium uppercase tracking-wide text-brame-teal dark:bg-brame-lime/15 dark:text-brame-lime">
      {t('cmp.cross.base')}
    </span>
  );
}

/**
 * One industry, several markets: pick the industry and a metric, tick the
 * countries, and read a bar per country for the metric and every metric side
 * by side underneath. One country is the **base** (the first one picked, or
 * whichever you make the base): every other column shows, in brackets, how it
 * differs from it. Independent of what is picked at the top of the page.
 */
export function CrossMarket({
  pool,
  config,
  onChange,
}: {
  pool: BenchmarkCampaign[];
  config: CrossMarketConfig;
  onChange: (config: CrossMarketConfig) => void;
}) {
  const { t, dateLocale } = useI18n();
  const industries = useMemo(() => [...new Set(pool.map((c) => c.industry))].sort(), [pool]);
  const markets = useMemo(() => [...new Set(pool.map((c) => c.market))].sort(), [pool]);
  // Start where there is a comparison to read straight away — until the config
  // says otherwise.
  const start = useMemo(() => startingPoint(pool), [pool]);
  const industry =
    config.industry && industries.includes(config.industry) ? config.industry : start.industry;
  const metricKey = config.metric;
  // Never empty — the busiest countries of the starting industry to begin with.
  const known = config.markets.filter((m) => markets.includes(m));
  const picked = known.length ? known : start.markets;
  const split = useMemo(() => marketSplit(pool, TODAY, [industry]), [pool, industry]);
  const update = (patch: Partial<CrossMarketConfig>) =>
    onChange({ ...config, industry, markets: picked, ...patch });
  const setIndustry = (i: string) => update({ industry: i });
  const setBase = (m: string | null) => update({ base: m });

  const countryName = useMemo(() => {
    try {
      const names = new Intl.DisplayNames([dateLocale], { type: 'region' });
      return (code: string) => names.of(code) ?? code;
    } catch {
      return (code: string) => code;
    }
  }, [dateLocale]);

  // A click adds a country (after the ones already picked) or drops it — but
  // never the last one.
  const toggleMarket = (m: string) =>
    update({
      markets: picked.includes(m)
        ? picked.length > 1
          ? picked.filter((x) => x !== m)
          : picked
        : [...picked, m],
    });

  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0];

  // The base is the first country picked until another is made the base; it
  // always leads the columns.
  const wantedBase = config.base;
  const base = wantedBase && picked.includes(wantedBase) ? wantedBase : picked[0];
  const rows = [base, ...picked.filter((m) => m !== base)].map((m) => ({
    market: m,
    row: split.rows.find((r) => r.market === m) ?? null,
  }));
  const baseRow = rows[0]?.row ?? null;
  // The base only means something once there is a second country to read against it.
  const comparing = rows.length >= 2;

  /** How a market differs from the base for one metric — none for the base
   *  itself, or when either side is under the sample floor. */
  const diffFor = (m: MetricDef, market: string, row: MarketSplitRow | null): number | null => {
    if (market === base || !row || !baseRow) return null;
    const own = m.stats(row);
    const ref = m.stats(baseRow);
    return meetsSample(own) && meetsSample(ref) ? own.avg - ref.avg : null;
  };

  /** One metric's value for one market, with its difference from the base —
   *  a note instead when too few campaigns stand behind it, a dash when none. */
  const valueOf = (m: MetricDef, market: string, row: MarketSplitRow | null) => {
    const s = row ? m.stats(row) : null;
    if (!s) return <span className="text-gray-300 dark:text-gray-600">{EMPTY_VALUE}</span>;
    if (s.n < MIN_COMPARE_SAMPLE) {
      return (
        <span className="text-xs font-normal text-gray-400">
          {t('cmp.matrix.thin', { n: s.n, min: MIN_COMPARE_SAMPLE })}
        </span>
      );
    }
    const diff = diffFor(m, market, row);
    return (
      <>
        {m.format(s.avg)}
        {diff !== null && <Delta diff={diff} isCount={m.key === 'clicks'} />}
      </>
    );
  };

  const max = Math.max(0, ...rows.map((r) => (r.row ? (metric.stats(r.row)?.avg ?? 0) : 0))) || 1;
  // On a phone the bars and the table give way to one card per country.
  const wide = useIsTablet();

  return (
    <Card>
      <div className="min-w-0 max-w-2xl">
        <SectionTitle hint={t('cmp.cross.hint', { min: MIN_COMPARE_SAMPLE })}>
          {t('cmp.cross.title')}
        </SectionTitle>
      </div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* Every country is a chip you can switch on and off. */}
        <div
          role="group"
          aria-label={t('cmp.cross.markets')}
          className="flex min-w-0 flex-wrap gap-1.5 sm:flex-1"
        >
          {markets.map((m) => {
            const on = picked.includes(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={on}
                onClick={() => toggleMarket(m)}
                className={cn(
                  'tnum rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brame-teal/50',
                  on
                    ? 'border-brame-teal bg-brame-teal text-white dark:border-brame-lime dark:bg-brame-lime dark:text-brame-dark'
                    : 'border-gray-200 text-gray-600 hover:border-brame-teal/50 hover:bg-brame-teal/5 dark:border-white/15 dark:text-gray-300 dark:hover:border-brame-lime/50 dark:hover:bg-brame-lime/10',
                )}
              >
                {countryName(m)}
              </button>
            );
          })}
        </div>
        <div className="order-first grid grid-cols-1 gap-2 sm:order-none sm:flex sm:flex-wrap">
          <FilterSelect
            className="w-full sm:w-44"
            value={industry}
            onChange={setIndustry}
            options={industries.map((i) => ({ value: i, label: i }))}
          />
          {wide && (
            <FilterSelect
              className="w-full sm:w-40"
              value={metricKey}
              onChange={(k) => update({ metric: k as MetricKey })}
              options={METRICS.map((m) => ({ value: m.key, label: t(metricLabelKey(m.key)) }))}
            />
          )}
        </div>
      </div>

      <div className="mb-5 rounded-lg bg-gray-50 px-4 py-3 dark:bg-white/5">
        {comparing ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <BaseBadge />
            <span className="font-medium text-brame-dark dark:text-gray-100">
              {countryName(base)}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {t('cmp.cross.baseNote', { market: countryName(base) })}
            </span>
          </div>
        ) : (
          <span className="text-sm text-gray-500 dark:text-gray-400">{t('cmp.cross.pickTwo')}</span>
        )}
      </div>

      {wide ? (
      <>
      <ul className="mb-6 space-y-2.5">
        {rows.map(({ market, row }) => {
          const s = row ? metric.stats(row) : null;
          return (
            <li
              key={market}
              className="grid grid-cols-[9rem_minmax(0,1fr)_9rem] items-center gap-x-3 gap-y-1 text-sm"
            >
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-brame-dark dark:text-gray-100">
                <span className="truncate">{countryName(market)}</span>
                {comparing && market === base && (
                  <BaseBadge />
                )}
              </span>
              {!row ? (
                <span className="col-span-2 text-xs text-gray-500 dark:text-gray-400">
                  {t('cmp.cross.noCampaigns', { industry })}
                </span>
              ) : !s || s.n < MIN_COMPARE_SAMPLE ? (
                <span className="col-span-2 text-xs text-gray-400 dark:text-gray-500">
                  {s ? t('cmp.matrix.thin', { n: s.n, min: MIN_COMPARE_SAMPLE }) : EMPTY_VALUE}
                </span>
              ) : (
                <>
                  <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-brame-teal dark:bg-brame-lime"
                      style={{ width: `${(s.avg / max) * 100}%` }}
                    />
                  </div>
                  <span className="tnum min-w-[4.5rem] text-right font-medium text-brame-dark dark:text-gray-100">
                    {valueOf(metric, market, row)}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-xs text-gray-500 dark:border-white/10 dark:text-gray-400">
              <th className="py-2 pr-4 text-left font-medium">{industry}</th>
              {rows.map((r) => (
                <th key={r.market} className="px-4 py-2 text-right font-medium">
                  <div className="flex items-center justify-end gap-1.5">
                    {r.market}
                    {comparing && r.market === base && <BaseBadge />}
                  </div>
                  {comparing && r.market !== base && (
                    <button
                      type="button"
                      onClick={() => setBase(r.market)}
                      className="mt-0.5 text-xs font-normal text-brame-teal hover:underline dark:text-brame-lime"
                    >
                      {t('cmp.cross.makeBase')}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m.key} className="border-b border-gray-100 dark:border-white/5">
                <th
                  scope="row"
                  className="py-2.5 pr-4 text-left font-medium text-brame-dark dark:text-gray-100"
                >
                  {t(metricLabelKey(m.key))}
                </th>
                {rows.map(({ market, row }) => (
                  <td key={market} className="tnum px-4 py-2.5 text-right text-brame-dark dark:text-gray-100">
                    {valueOf(m, market, row)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="text-xs text-gray-500 dark:text-gray-400">
              <th scope="row" className="py-2.5 pr-4 text-left font-normal">
                {t('cmp.cross.inSample')}
              </th>
              {rows.map(({ market, row }) => (
                <td key={market} className="tnum px-4 py-2.5 text-right">
                  {row?.campaigns ?? 0}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      </>
      ) : (
        <ul className="grid grid-cols-1 gap-4">
          {rows.map(({ market, row }) => (
            <li
              key={market}
              className="rounded-2xl border border-gray-200 p-4 dark:border-white/10"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium text-brame-dark dark:text-gray-100">
                  {countryName(market)}
                  {comparing && market === base && <BaseBadge />}
                </span>
                {comparing && market !== base && (
                  <button
                    type="button"
                    onClick={() => setBase(market)}
                    className="text-sm font-medium text-brame-teal hover:underline dark:text-brame-lime"
                  >
                    {t('cmp.cross.makeBase')}
                  </button>
                )}
              </div>
              {!row ? (
                <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
                  {t('cmp.cross.noCampaigns', { industry })}
                </p>
              ) : (
                <dl className="mt-3">
                  {METRICS.map((m) => (
                    <div
                      key={m.key}
                      className="flex items-baseline justify-between gap-3 border-t border-gray-100 py-2.5 dark:border-white/5"
                    >
                      <dt className="text-sm text-gray-500 dark:text-gray-400">{t(metricLabelKey(m.key))}</dt>
                      <dd className="tnum text-right font-medium text-brame-dark dark:text-gray-100">
                        {valueOf(m, market, row)}
                      </dd>
                    </div>
                  ))}
                  <div className="flex items-baseline justify-between gap-3 border-t border-gray-100 pt-2.5 text-xs text-gray-500 dark:border-white/5 dark:text-gray-400">
                    <dt>{t('cmp.cross.inSample')}</dt>
                    <dd className="tnum">{row.campaigns}</dd>
                  </div>
                </dl>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}