import { Loader2, RotateCw } from 'lucide-react';
import { useFormatters, useI18n } from '@/i18n';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useSortedRows } from '@/hooks/useSortedRows';
import { useSimulatedAction } from '@/hooks/useSimulatedAction';
import { EMPTY_VALUE, fmtDuration, fmtInt } from '@/lib/format';
import { Button, Card, Pill, ProgressBar } from '@/components/ui';
import { ErrorState, PageSkeleton } from '@/components/feedback';
import { Page, PageHeader, SectionTitle } from '@/components/page';
import { SortableTh, Table, Td } from '@/components/table';
import { LivePill, SOURCE_KEYS, useCampaigns } from '@/features/campaigns';
import type { SyncRun } from '@/types';
import { useSyncRuns } from '@/api/hooks/useSyncRuns';
import { ConnectorCard } from '../components/ConnectorCard';
import { LastSyncStatus, SyncStatusPill } from '../components/LastSyncStatus';
import { lastRunFor } from '../lib/syncStatus';

type SortCol = 'source' | 'started' | 'status' | 'rowsWritten' | 'campaigns' | 'duration' | 'note';

/**
 * Operator-facing view of where the numbers come from. Included because the
 * blank-not-zero rule only works if somebody can see *why* a source is blank.
 *
 * Salesforce, ATK and NEXD always run in that order — Salesforce first
 * (campaign/client metadata), then the two analytics pulls — each polled
 * every 6 hours. Klea's own instrumentation is the only live source and has
 * no "last sync" of its own.
 */
export function ConnectorsPage() {
  const { t } = useI18n();
  usePageTitle(t('connectors.title'));
  const { fmtTime, relativeTime } = useFormatters();
  const { data: campaigns = [], isLoading, isError, refetch } = useCampaigns();
  const { data: runs = [], isLoading: runsLoading, isError: runsError, refetch: refetchRuns } = useSyncRuns();
  const [running, runAllNow] = useSimulatedAction();

  const sourceLabel = (source: SyncRun['source']) => t(`connectors.source.${source}`);

  const { sorted, sort, onToggle } = useSortedRows<SyncRun, SortCol>(
    runs,
    {
      source: (r) => sourceLabel(r.source),
      started: (r) => Date.parse(r.startedAt),
      status: (r) => r.status,
      rowsWritten: (r) => r.rowsWritten,
      campaigns: (r) => r.campaignsTouched,
      duration: (r) => r.durationMs,
      note: (r) => r.note,
    },
    // The runs arrive newest first.
    { key: 'started', desc: true }
  );

  if (isLoading || runsLoading) return <PageSkeleton variant="list" />;
  if (isError || runsError)
    return (
      <ErrorState
        onRetry={() => {
          refetch();
          refetchRuns();
        }}
      />
    );

  const salesforceRun = lastRunFor(runs, 'salesforce');
  const periodic = <Pill tone="amber">{t('connectors.periodic')}</Pill>;

  return (
    <Page fill>
      <PageHeader title={t('connectors.title')} subtitle={t('connectors.subtitle')} />

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-4">
        <ConnectorCard name={sourceLabel('salesforce')} description={t('connectors.salesforceHint')} badge={periodic}>
          {salesforceRun && (
            <div className="mt-3 flex items-baseline justify-between text-xs">
              <span className="text-gray-500 dark:text-gray-400">{t('connectors.coverage')}</span>
              <span className="tnum font-medium text-brame-dark dark:text-gray-100">
                {salesforceRun.campaignsTouched} {t('connectors.col.campaigns').toLowerCase()}
              </span>
            </div>
          )}
          <LastSyncStatus run={salesforceRun} />
        </ConnectorCard>

        {SOURCE_KEYS.map((key) => {
          const withData = campaigns.filter((c) => c.sources[key]).length;
          const pct = campaigns.length ? withData / campaigns.length : 0;
          const live = key === 'custom';
          return (
            <ConnectorCard
              key={key}
              name={sourceLabel(key)}
              description={t('connectors.primaryFor', { count: campaigns.filter((c) => c.primarySource === key).length })}
              badge={live ? <LivePill label={t('connectors.realTime')} /> : periodic}
            >
              <div className="mt-3">
                <div className="mb-1 flex items-baseline justify-between text-xs">
                  <span className="text-gray-500 dark:text-gray-400">{t('connectors.coverage')}</span>
                  <span className="tnum font-medium text-brame-dark dark:text-gray-100">
                    {withData} / {campaigns.length}
                  </span>
                </div>
                <ProgressBar value={pct} barClassName={pct === 1 ? 'bg-green-500' : 'bg-amber-400'} />
                {pct < 1 && (
                  <div className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                    {t('connectors.coverageGap', { count: campaigns.length - withData })}
                  </div>
                )}
              </div>
              {!live && <LastSyncStatus run={lastRunFor(runs, key)} />}
            </ConnectorCard>
          );
        })}
      </div>

      <Card padded={false} className="flex-1">
        <div className="p-4 pb-0">
          <SectionTitle
            hint={t('connectors.historyHint')}
            action={
              <Button
                size="sm"
                icon={running ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />}
                disabled={running}
                onClick={runAllNow}
              >
                {running ? t('connectors.running') : t('connectors.runAllNow')}
              </Button>
            }
          >
            {t('connectors.historyTitle')}
          </SectionTitle>
        </div>
        <Table className="px-4 pb-3">
          <thead>
            <tr>
              <SortableTh col="source" sort={sort} onToggle={onToggle}>{t('connectors.col.source')}</SortableTh>
              <SortableTh col="started" sort={sort} onToggle={onToggle}>{t('connectors.col.started')}</SortableTh>
              <SortableTh col="status" sort={sort} onToggle={onToggle}>{t('connectors.col.status')}</SortableTh>
              <SortableTh col="rowsWritten" align="right" sort={sort} onToggle={onToggle} className="max-md:hidden">
                {t('connectors.col.rowsWritten')}
              </SortableTh>
              <SortableTh col="campaigns" align="right" sort={sort} onToggle={onToggle} className="max-md:hidden">
                {t('connectors.col.campaigns')}
              </SortableTh>
              <SortableTh col="duration" align="right" sort={sort} onToggle={onToggle} className="max-md:hidden">
                {t('connectors.col.duration')}
              </SortableTh>
              <SortableTh col="note" sort={sort} onToggle={onToggle} className="max-md:hidden">
                {t('connectors.col.note')}
              </SortableTh>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id}>
                <Td className="font-medium">{sourceLabel(r.source)}</Td>
                <Td>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span>{fmtTime(r.startedAt)}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500">{relativeTime(r.startedAt)}</span>
                  </div>
                </Td>
                <Td>
                  <SyncStatusPill status={r.status} />
                </Td>
                <Td align="right" className="max-md:hidden">{fmtInt(r.rowsWritten)}</Td>
                <Td align="right" className="max-md:hidden">{r.campaignsTouched}</Td>
                <Td align="right" className="max-md:hidden">{fmtDuration(r.durationMs)}</Td>
                <Td className="text-xs text-gray-500 max-md:hidden dark:text-gray-400">{r.note ?? EMPTY_VALUE}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </Page>
  );
}
