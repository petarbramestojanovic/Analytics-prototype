import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { paths } from '@/config/paths';
import { useI18n } from '@/i18n';
import { useSortedRows } from '@/hooks/useSortedRows';
import { Card, CardHeader, Pill, Tooltip } from '@/components/ui';
import { EmptyText } from '@/components/feedback';
import { SortableTh, Table, Td, Tr } from '@/components/table';
import { DeltaValue, TextLink } from '@/components/display';
import { sourceMeta, type DivergenceRow } from '@/features/campaigns';
import type { Campaign } from '@/types';

type SortCol = 'campaign' | 'comparing' | 'metric' | 'delta' | 'read';

/** An alert with the texts its columns show, worked out once so a sort can use them. */
interface AlertRow {
  alert: DivergenceRow;
  comparing: string;
  metricLabel: string;
}

const READ_RANK: Record<DivergenceRow['read'], number> = { inLine: 0, watch: 1, investigate: 2 };

const ALERT_SORT: Record<SortCol, (r: AlertRow) => number | string | null> = {
  campaign: (r) => r.alert.campaignName,
  comparing: (r) => r.comparing,
  metric: (r) => r.metricLabel,
  delta: (r) => r.alert.delta,
  read: (r) => READ_RANK[r.alert.read],
};

/** The standing source-divergence alerts for one client's campaigns. */
export function ClientAlertsCard({ alerts, campaigns }: { alerts: DivergenceRow[]; campaigns: Campaign[] }) {
  const { t } = useI18n();
  const byId = useMemo(() => new Map(campaigns.map((c) => [c.id, c])), [campaigns]);
  const rows = useMemo<AlertRow[]>(
    () =>
      alerts.map((alert) => {
        const campaign = byId.get(alert.campaignId);
        const label = (s: DivergenceRow['baseline']) => (campaign ? sourceMeta(campaign, s).label : s);
        return {
          alert,
          comparing: `${label(alert.baseline)} ${label(alert.check)}`,
          metricLabel: t(`metric.${alert.metric}.label`),
        };
      }),
    [alerts, byId, t],
  );
  const { sorted, sort, onToggle } = useSortedRows<AlertRow, SortCol>(rows, ALERT_SORT);

  return (
    <Card padded={false} className="mb-5">
      <CardHeader
        title={t('companyDetail.alertsTitle')}
        hint={t('companyDetail.alertsHint')}
        actions={
          <TextLink to={paths.alerts} newTab>
            {t('companyDetail.manageAlerts')}
          </TextLink>
        }
      />
      {alerts.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <ShieldCheck size={28} className="mx-auto mb-2 text-gray-300 dark:text-gray-600" />
          <EmptyText className="p-0">{t('companyDetail.alertsEmpty')}</EmptyText>
        </div>
      ) : (
        <Table>
          <thead>
            <tr>
              <SortableTh col="campaign" sort={sort} onToggle={onToggle}>{t('alerts.col.campaign')}</SortableTh>
              <SortableTh col="comparing" sort={sort} onToggle={onToggle}>{t('alerts.col.comparing')}</SortableTh>
              <SortableTh col="metric" sort={sort} onToggle={onToggle}>{t('alerts.col.metric')}</SortableTh>
              <SortableTh col="delta" align="right" sort={sort} onToggle={onToggle}>
                {t('alerts.col.delta')}
              </SortableTh>
              <SortableTh col="read" sort={sort} onToggle={onToggle}>{t('alerts.col.read')}</SortableTh>
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ alert: row }) => {
              const campaign = byId.get(row.campaignId);
              const label = (s: DivergenceRow['baseline']) => (campaign ? sourceMeta(campaign, s).label : s);
              return (
                <Tr key={`${row.campaignId}-${row.check}-${row.metric}`} to={paths.campaign(row.campaignId)} newTab>
                  <Td>
                    <TextLink to={paths.campaign(row.campaignId)} variant="record" newTab>
                      {row.campaignName}
                    </TextLink>
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1.5">
                      {label(row.baseline)} <span className="text-gray-400">vs</span> {label(row.check)}
                      {row.cadenceGap && <Tooltip text={t('alerts.cadenceGapNote')} />}
                    </span>
                  </Td>
                  <Td>{t(`metric.${row.metric}.label`)}</Td>
                  <Td align="right">
                    <DeltaValue delta={row.delta} severity={row.read} />
                  </Td>
                  <Td>
                    <Pill tone={row.tone}>{t(`detail.read.${row.read}`)}</Pill>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
