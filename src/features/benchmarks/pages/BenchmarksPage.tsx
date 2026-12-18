import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { paths } from '@/config/paths';
import { useI18n } from '@/i18n';
import { usePageTitle } from '@/hooks/usePageTitle';
import { DEFAULT_PAGE_SIZE, usePagination } from '@/hooks/usePagination';
import { cn } from '@/lib/cn';
import { useIsDesktop } from '@/hooks/useMediaQuery';
import { EMPTY_VALUE, fmtCompact, fmtInt, fmtMetric } from '@/lib/format';
import { compareValues, toggleSort, type SortState } from '@/lib/sort';
import { CARD_LINK, Card, CardFooter, Tabs, Tooltip } from '@/components/ui';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback';
import { Page, PageHeader, PeriodPicker, SortBar } from '@/components/page';
import { Pagination, SortableTh, Table, Td, Tr } from '@/components/table';
import { CardStat, StatGrid, SummaryTile, TextLink } from '@/components/display';
import { MetricIcon } from '@/features/campaigns';
import { useBenchmarks } from '@/api/hooks/useBenchmarks';
import { useDimensions } from '../hooks/useDimensions';
import { useBenchmarkPeriod } from '../hooks/useBenchmarkPeriod';
import { BenchmarkViewTabs } from '../components/BenchmarkViewTabs';
import { LowSamplePill } from '../components/LowSamplePill';
import { parseBenchmarkView } from '../lib/benchmarkView';
import { BenchmarkPoolView } from './BenchmarkCompareViews';
import { TrendIcon } from '../components/TrendIndicator';
import {
  parseDimension,
  type BenchmarkGroup,
  type BenchmarkMetric,
  type Dimension,
} from '../lib/benchmarks';

type SortKey = 'group' | 'campaigns' | 'impressions' | BenchmarkMetric;

/** Table column order — engagement rate, then CTR, then viewability, per the
 *  agreed reading order. The chart's own metric dropdown doesn't touch this:
 *  the table always shows all three, side by side. */
const TABLE_METRICS: BenchmarkMetric[] = ['engagementRate', 'ctr', 'viewability'];

/** Missing stats sort last regardless of direction — a group whose sources
 *  never measured this metric is not "the worst performer". */
function sortValue(g: BenchmarkGroup, key: SortKey): number | string {
  switch (key) {
    case 'group':
      return g.displayName.toLowerCase();
    case 'campaigns':
      return g.campaignCount;
    case 'impressions':
      return g.impressions;
    default:
      return g.stats[key]?.avg ?? -1;
  }
}

/**
 * Cross-client comparison, redone from the KPI platform's three separate
 * category/country/client pages. One view with a dimension switcher rather
 * than three near-identical files — the only thing that actually differed
 * between them was which field the rows grouped on.
 */
export function BenchmarksPage() {
  const [params] = useSearchParams();
  const view = parseBenchmarkView(params.get('view'));
  return view === 'rankings' ? <RankingsView /> : <BenchmarkPoolView view={view} />;
}

function RankingsView() {
  const { t } = useI18n();
  usePageTitle(t('benchmarks.title'));

  // The dimension lives in the URL so a link to "by client" survives being
  // pasted into Slack.
  const [params, setParams] = useSearchParams();
  const dimensions = useDimensions();
  const requested = parseDimension(params.get('dimension'));
  const dimension = dimensions.includes(requested) ? requested : dimensions[0];
  const setDimension = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('dimension', value);
        return next;
      },
      { replace: true }
    );

  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'impressions', desc: true });
  const { filters: period, setFilter: setPeriod, range, scope } = useBenchmarkPeriod();
  // The group table needs room for seven columns; below that, each group is a card.
  const wide = useIsDesktop();
  const { data, isLoading, isError, refetch } = useBenchmarks(dimension, true, scope);

  const rows = useMemo(
    () =>
      [...(data?.groups ?? [])].sort((a, b) => {
        const cmp = compareValues(sortValue(a, sort.key), sortValue(b, sort.key));
        return sort.desc ? -cmp : cmp;
      }),
    [data, sort],
  );

  const { paged, pagination } = usePagination(rows, DEFAULT_PAGE_SIZE, [sort, dimension]);

  if (isLoading) return <PageSkeleton variant="list" />;
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;

  return (
    <Page>
      <PageHeader
        title={t('benchmarks.title')}
        subtitle={t('benchmarks.subtitle')}
        actions={
          <PeriodPicker allowAll align="end" showYoy={false} filters={period} range={range} onChange={setPeriod} />
        }
      />

      <BenchmarkViewTabs view="rankings" />

      <StatGrid columns={3}>
        <SummaryTile
          label={t('benchmarks.tile.avgEngagement')}
          hint={t('benchmarks.tile.avgHint')}
          value={fmtMetric('engagementRate', data.overall.engagementRate?.avg)}
          icon={<MetricIcon metric="engagementRate" />}
        />
        <SummaryTile
          label={t('benchmarks.tile.avgCtr')}
          hint={t('benchmarks.tile.avgHint')}
          value={fmtMetric('ctr', data.overall.ctr?.avg)}
          icon={<MetricIcon metric="ctr" />}
        />
        <SummaryTile
          label={t('benchmarks.tile.avgViewability')}
          hint={t('benchmarks.tile.avgHint')}
          value={fmtMetric('viewability', data.overall.viewability?.avg)}
          icon={<MetricIcon metric="viewability" />}
        />
      </StatGrid>

      {/* What the groups are cut by — every figure below only means something once you know it. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Tabs
          onPage
          value={dimension}
          onChange={setDimension}
          groupLabel={t('benchmarks.groupBy')}
          options={dimensions.map((d) => ({ value: d, label: t(`benchmarks.dimension.${d}`) }))}
        />
      </div>

      {data.groups.length === 0 ? (
        <EmptyState icon={<BarChart3 size={32} />} title={t('benchmarks.empty.title')} body={t('benchmarks.empty.body')} />
      ) : (
        <>
          <Card padded={false}>
            {wide ? (
            <Table>
              <thead>
                <tr>
                  <SortableTh col="group" sort={sort} onToggle={(k) => setSort((s) => toggleSort(s, k))}>
                    {t('benchmarks.col.group')}
                  </SortableTh>
                  <SortableTh col="campaigns" align="right" sort={sort} onToggle={(k) => setSort((s) => toggleSort(s, k))}>
                    {t('benchmarks.col.campaigns')}
                  </SortableTh>
                  <SortableTh col="impressions" align="right" sort={sort} onToggle={(k) => setSort((s) => toggleSort(s, k))}>
                    {t('benchmarks.col.impressions')}
                  </SortableTh>
                  {TABLE_METRICS.map((m) => (
                    <SortableTh key={m} col={m} align="center" sort={sort} onToggle={(k) => setSort((s) => toggleSort(s, k))}>
                      {t(`metric.${m}.label`)}
                    </SortableTh>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.map((g) => (
                  <GroupRow key={g.key} group={g} dimension={dimension} />
                ))}
              </tbody>
            </Table>
            ) : (
              <>
                <GroupSortBar sort={sort} onSort={setSort} />
                <ul className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                  {paged.map((g) => (
                    <li key={g.key}>
                      <GroupCard group={g} dimension={dimension} />
                    </li>
                  ))}
                </ul>
              </>
            )}
            <CardFooter>
              <Pagination {...pagination} />
            </CardFooter>
          </Card>
        </>
      )}
    </Page>
  );
}

/** The groups table on a small screen: a card per group — the numbers that
 *  matter, each metric with its trend, and how it sits against KLEA. */
function GroupCard({
  group,
  dimension,
}: {
  group: BenchmarkGroup;
  dimension: Dimension;
}) {
  const { t } = useI18n();
  return (
    <Link
      to={paths.benchmarkGroup(dimension, group.key)}
      className={cn(CARD_LINK, 'flex h-full flex-col p-4')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="break-words font-medium text-brame-dark dark:text-gray-100">{group.displayName}</div>
          <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {t('cmp.matrix.sampleValue', { n: group.campaignCount })} · {fmtCompact(group.impressions)}{' '}
            {t('benchmarks.col.impressions')}
          </div>
        </div>
        {group.lowSample && <LowSamplePill />}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-gray-100 pt-4 dark:border-white/10">
        {TABLE_METRICS.map((m) => {
          const stats = group.stats[m];
          return (
            <CardStat
              key={m}
              label={m === 'engagementRate' ? t('cmp.charts.metricShort.engagementRate') : t(`metric.${m}.label`)}
              valueClassName="inline-flex items-center gap-1"
            >
              {stats ? fmtMetric(m, stats.avg) : EMPTY_VALUE}
              {stats && <TrendIcon trend={group.trends[m].trend} />}
            </CardStat>
          );
        })}
      </dl>
    </Link>
  );
}

/** Cards have no column headers to click, so this is how they are sorted. */
function GroupSortBar({ sort, onSort }: { sort: SortState<SortKey>; onSort: (s: SortState<SortKey>) => void }) {
  const { t } = useI18n();
  const fields = [
    { value: 'group', label: t('benchmarks.col.group') },
    { value: 'campaigns', label: t('benchmarks.col.campaigns') },
    { value: 'impressions', label: t('benchmarks.col.impressions') },
    ...TABLE_METRICS.map((m) => ({ value: m, label: t(`metric.${m}.label`) })),
  ];
  return (
    <SortBar
      className="border-b"
      fields={fields}
      value={sort.key}
      desc={sort.desc}
      onChange={({ field, desc }) => onSort({ key: (field ?? sort.key) as SortKey, desc })}
    />
  );
}

function GroupRow({
  group,
  dimension,
}: {
  group: BenchmarkGroup;
  dimension: Dimension;
}) {
  const { t } = useI18n();

  return (
    <Tr to={paths.benchmarkGroup(dimension, group.key)}>
      <Td>
        <TextLink to={paths.benchmarkGroup(dimension, group.key)} variant="record">
          {group.displayName}
        </TextLink>
        {group.lowSample && (
          <span className="ml-2 inline-flex align-middle">
            <LowSamplePill />
          </span>
        )}
      </Td>
      <Td align="right">{fmtInt(group.campaignCount)}</Td>
      <Td align="right">{fmtCompact(group.impressions)}</Td>
      {TABLE_METRICS.map((m) => {
        const stats = group.stats[m];
        return (
          <Td key={m} align="center">
            {stats ? (
              <span className="inline-flex items-center gap-1.5 font-medium">
                {fmtMetric(m, stats.avg)}
                <TrendIcon trend={group.trends[m].trend} />
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-gray-400 dark:text-gray-500">
                {EMPTY_VALUE}
                <Tooltip text={t('benchmarks.notMeasured')} />
              </span>
            )}
          </Td>
        );
      })}
    </Tr>
  );
}
