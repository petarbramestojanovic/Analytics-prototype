import { useParams, useSearchParams } from 'react-router-dom';
import { paths } from '@/config/paths';
import { useFormatters, useI18n } from '@/i18n';
import { usePageTitle } from '@/hooks/usePageTitle';
import { DEFAULT_PAGE_SIZE, usePagination } from '@/hooks/usePagination';
import { useSortedRows } from '@/hooks/useSortedRows';
import { fmtCompact, fmtMetric } from '@/lib/format';
import { Card, CardFooter, CardHeader, Pill } from '@/components/ui';
import { ErrorState, PageSkeleton } from '@/components/feedback';
import { NotFoundState, Page, PageHeader, SectionTitle } from '@/components/page';
import { Pagination, SortableTh, Table, Td, Tr } from '@/components/table';
import { StatGrid, TextLink } from '@/components/display';
import { DeliveryBar, MetricTile } from '@/features/campaigns';
import type { BenchmarkCampaign } from '@/types';
import { useSession } from '@/features/session';
import { useBenchmarkGroup } from '@/api/hooks/useBenchmarks';
import { BenchmarkValue } from '../components/BenchmarkValue';
import { DistributionColumn } from '../components/DistributionColumn';
import { LowSamplePill } from '../components/LowSamplePill';
import { TrendPill } from '../components/TrendIndicator';
import {
  BENCHMARK_METRICS,
  MIN_BENCHMARK_ACTIVE_DAYS,
  parseBenchmarkMetric,
  parseDimension,
  type BenchmarkMetric,
  type Dimension,
} from '../lib/benchmarks';

type SortCol = 'campaign' | 'account' | 'client' | 'market' | 'flight' | 'impressions' | 'delivery' | BenchmarkMetric;

const CAMPAIGN_SORT: Record<SortCol, (c: BenchmarkCampaign) => number | string | null> = {
  campaign: (c) => c.name,
  account: (c) => c.accountName ?? '',
  client: (c) => c.companyName,
  market: (c) => c.market,
  flight: (c) => c.flightStart,
  impressions: (c) => c.impressions,
  delivery: (c) => c.deliveryPacing,
  ctr: (c) => c.ctr,
  viewability: (c) => c.viewability,
  engagementRate: (c) => c.engagementRate,
};

/**
 * One bucket's distribution and the campaigns behind it. Generic across all
 * three dimensions — the KPI dashboard had this as three ~420-line files whose
 * only real difference was a heading.
 */
export function BenchmarkDetailPage() {
  const { dimension: rawDimension, key: rawKey } = useParams<{ dimension: string; key: string }>();
  const [params] = useSearchParams();
  const { t } = useI18n();

  const dimension = parseDimension(rawDimension);
  // An agency's (or a client's) campaigns are all its own, so the Account column says nothing.
  const { seatCategory } = useSession();
  const hideAccount = seatCategory === 'account' || seatCategory === 'client';
  const hideClient = seatCategory === 'client';
  const key = rawKey ? decodeURIComponent(rawKey) : undefined;
  // Carry the metric choice through from the overview, so drilling in keeps
  // whichever metric the user was already looking at.
  const metric = parseBenchmarkMetric(params.get('metric'));

  const { data, isLoading, isError, refetch } = useBenchmarkGroup(dimension, key);
  usePageTitle(data?.group.displayName);
  const {
    sorted,
    sort,
    onToggle,
  } = useSortedRows<BenchmarkCampaign, SortCol>(data?.group.campaigns ?? [], CAMPAIGN_SORT, {
    key: 'impressions',
    desc: true,
  });
  const { paged, pagination } = usePagination(sorted, DEFAULT_PAGE_SIZE, [dimension, key, sort]);

  const backTo = paths.benchmarks({ dimension, metric });

  if (isLoading) return <PageSkeleton variant="dashboard" />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;

  if (!data) {
    return (
      <NotFoundState
        title={t('benchmarkDetail.notFoundTitle')}
        body={t('benchmarkDetail.notFoundBody')}
        backTo={backTo}
        backLabel={t('benchmarkDetail.back')}
      />
    );
  }

  const { group, overall } = data;

  return (
    <Page>
      <PageHeader
        back={{ to: backTo, label: t('benchmarkDetail.back') }}
        title={group.displayName}
        badges={
          <>
            <Pill tone="neutral">{t(`benchmarks.dimension.${dimension}`)}</Pill>
            {group.lowSample && <LowSamplePill />}
            <TrendPill trend={group.trend} pct={group.trendPct} />
          </>
        }
        subtitle={t('benchmarkDetail.eligible', {
          eligible: group.eligibleCount,
          total: group.campaignCount,
        })}
        className="mb-5"
      />

      <StatGrid>
        <MetricTile metric="impressions" value={group.impressions} />
        {(['ctr', 'viewability', 'engagementRate'] as const).map((m) => (
          <MetricTile key={m} metric={m} value={group.stats[m]?.avg} />
        ))}
      </StatGrid>

      <Card className="mb-5">
        <SectionTitle hint={t('benchmarkDetail.distributionHint')}>
          {t('benchmarkDetail.distributionTitle')}
        </SectionTitle>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {BENCHMARK_METRICS.map((m) => (
            <DistributionColumn key={m} metric={m} stats={group.stats[m]} overall={overall[m]} />
          ))}
        </div>
      </Card>

      <Card padded={false}>
        <CardHeader
          title={t('benchmarkDetail.campaignsTitle')}
          hint={t('benchmarkDetail.campaignsHint')}
        />
        <Table>
          <thead>
            <tr>
              <SortableTh col="campaign" sort={sort} onToggle={onToggle}>{t('benchmarkDetail.col.campaign')}</SortableTh>
              {!hideAccount && (
                <SortableTh col="account" sort={sort} onToggle={onToggle}>{t('campaigns.col.account')}</SortableTh>
              )}
              {dimension !== 'client' && !hideClient && (
                <SortableTh col="client" sort={sort} onToggle={onToggle}>{t('benchmarkDetail.col.client')}</SortableTh>
              )}
              {dimension !== 'market' && (
                <SortableTh col="market" sort={sort} onToggle={onToggle}>{t('benchmarkDetail.col.market')}</SortableTh>
              )}
              <SortableTh col="flight" sort={sort} onToggle={onToggle}>{t('benchmarkDetail.col.flight')}</SortableTh>
              <SortableTh col="impressions" align="right" sort={sort} onToggle={onToggle}>
                {t('benchmarks.col.impressions')}
              </SortableTh>
              {BENCHMARK_METRICS.map((m) => (
                <SortableTh key={m} col={m} align="right" sort={sort} onToggle={onToggle}>
                  {t(`metric.${m}.label`)}
                </SortableTh>
              ))}
              <SortableTh col="delivery" align="right" sort={sort} onToggle={onToggle}>
                {t('campaigns.col.delivery')}
              </SortableTh>
            </tr>
          </thead>
          <tbody>
            {paged.map((c) => (
              <CampaignRow key={c.id} campaign={c} dimension={dimension} hideAccount={hideAccount} hideClient={hideClient} />
            ))}
          </tbody>
        </Table>
        {group.campaigns.length > 0 && (
          <CardFooter>
            <Pagination {...pagination} />
          </CardFooter>
        )}
      </Card>
    </Page>
  );
}

function CampaignRow({
  campaign,
  dimension,
  hideAccount,
  hideClient,
}: {
  campaign: BenchmarkCampaign;
  dimension: Dimension;
  hideAccount: boolean;
  hideClient: boolean;
}) {
  const { t } = useI18n();
  const { fmtDateRange } = useFormatters();
  const excluded = campaign.activeDays < MIN_BENCHMARK_ACTIVE_DAYS;

  return (
    <Tr to={paths.campaign(campaign.id.replace(/^bm-live-/, ''))} newTab>
      <Td>
        {/* Benchmark rows projected from a live campaign carry its id behind a
            `bm-live-` prefix (see api/mock/data.ts projectLiveCampaign). */}
        <TextLink to={paths.campaign(campaign.id.replace(/^bm-live-/, ''))} variant="record" newTab>
          {campaign.name}
        </TextLink>
        {excluded && (
          <span className="ml-2 inline-flex align-middle">
            <Pill
              tone="amber"
              title={t('benchmarkDetail.excludedHint', {
                days: campaign.activeDays,
                floor: MIN_BENCHMARK_ACTIVE_DAYS,
              })}
            >
              {t('benchmarkDetail.excluded')}
            </Pill>
          </span>
        )}
      </Td>
      {!hideAccount && <Td>{campaign.accountName ?? t('campaigns.account.direct')}</Td>}
      {dimension !== 'client' && !hideClient && <Td>{campaign.companyName}</Td>}
      {dimension !== 'market' && (
        <Td>
          <Pill tone="teal">{campaign.market}</Pill>
        </Td>
      )}
      <Td>
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {fmtDateRange(campaign.flightStart, campaign.flightEnd)}
        </span>
      </Td>
      <Td align="right">{fmtCompact(campaign.impressions)}</Td>
      {BENCHMARK_METRICS.map((m) => (
        <Td key={m} align="right">
          <BenchmarkValue
            value={campaign[m]}
            metric={m}
            companyId={campaign.companyId}
            industry={campaign.industry}
          >
            {fmtMetric(m, campaign[m])}
          </BenchmarkValue>
        </Td>
      ))}
      <Td align="right">
        <DeliveryBar pacing={campaign.deliveryPacing} health={campaign.deliveryHealth} />
      </Td>
    </Tr>
  );
}
