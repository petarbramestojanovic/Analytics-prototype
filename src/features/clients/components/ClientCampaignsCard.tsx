import { paths } from '@/config/paths';
import { useI18n } from '@/i18n';
import { DEFAULT_PAGE_SIZE, usePagination } from '@/hooks/usePagination';
import { useSortedRows } from '@/hooks/useSortedRows';
import { Card, CardFooter, CardHeader } from '@/components/ui';
import { EmptyText } from '@/components/feedback';
import { Pagination, SortableTh, Table, Td, Tr } from '@/components/table';
import {
  CampaignNameCell,
  DeliveryBar,
  deliveryPacing,
  MetricValueCell,
  primarySeries,
  sourceMeta,
} from '@/features/campaigns';
import type { Campaign } from '@/types';

type MetricCol = 'impressions' | 'ctr' | 'viewability' | 'engagementRate';
type SortCol = 'campaign' | 'account' | 'primarySource' | 'delivery' | MetricCol;

const METRICS: MetricCol[] = ['impressions', 'ctr', 'viewability', 'engagementRate'];

/** A metric the primary source doesn't measure has no value and sorts last. */
const CAMPAIGN_SORT: Record<SortCol, (c: Campaign) => number | string | null | undefined> = {
  campaign: (c) => c.name,
  account: (c) => c.accountName,
  primarySource: (c) => sourceMeta(c, c.primarySource).label,
  impressions: (c) => primarySeries(c)?.totals.impressions,
  ctr: (c) => primarySeries(c)?.totals.ctr,
  viewability: (c) => primarySeries(c)?.totals.viewability,
  engagementRate: (c) => primarySeries(c)?.totals.engagementRate,
  delivery: (c) => deliveryPacing(c),
};

/** Every campaign of one client, with its headline numbers. */
export function ClientCampaignsCard({ campaigns }: { campaigns: Campaign[] }) {
  const { t } = useI18n();
  const { sorted, sort, onToggle } = useSortedRows<Campaign, SortCol>(campaigns, CAMPAIGN_SORT);
  const { paged, pagination } = usePagination(sorted, DEFAULT_PAGE_SIZE, [sort]);
  return (
    <Card padded={false} className="mb-5">
      <CardHeader title={t('companyDetail.campaignsTitle')} hint={t('companyDetail.campaignsHint')} />
      {campaigns.length === 0 ? (
        <EmptyText>{t('companyDetail.campaignsEmpty')}</EmptyText>
      ) : (
        <Table>
          <thead>
            <tr>
              <SortableTh col="campaign" sort={sort} onToggle={onToggle}>{t('campaigns.col.campaign')}</SortableTh>
              <SortableTh col="account" sort={sort} onToggle={onToggle}>{t('campaigns.col.account')}</SortableTh>
              <SortableTh col="primarySource" sort={sort} onToggle={onToggle}>
                {t('campaigns.col.primarySource')}
              </SortableTh>
              {METRICS.map((m) => (
                <SortableTh key={m} col={m} align="right" sort={sort} onToggle={onToggle}>
                  {m === 'impressions' ? t('campaigns.col.impressions') : t(`metric.${m}.label`)}
                </SortableTh>
              ))}
              <SortableTh col="delivery" align="right" sort={sort} onToggle={onToggle}>
                {t('campaigns.col.delivery')}
              </SortableTh>
            </tr>
          </thead>
          <tbody>
            {paged.map((c) => (
              <Tr key={c.id} to={paths.campaign(c.id)} newTab>
                <Td>
                  <CampaignNameCell campaign={c} newTab />
                </Td>
                <Td>{c.accountName ?? t('campaigns.account.direct')}</Td>
                <Td>{sourceMeta(c, c.primarySource).label}</Td>
                {METRICS.map((m) => (
                  <Td key={m} align="right">
                    <MetricValueCell campaign={c} metric={m} />
                  </Td>
                ))}
                <Td align="right">
                  <DeliveryBar pacing={deliveryPacing(c)} health={c.delivery.health} expectedPacing={c.delivery.expectedPacing} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {campaigns.length > DEFAULT_PAGE_SIZE && (
        <CardFooter>
          <Pagination {...pagination} />
        </CardFooter>
      )}
    </Card>
  );
}
