import { useMemo } from 'react';
import { ImageOff } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useSortedRows } from '@/hooks/useSortedRows';
import { EMPTY_VALUE, fmtInt, fmtPct } from '@/lib/format';
import { slugify } from '@/lib/text';
import { Card, ProgressBar, Tabs } from '@/components/ui';
import { EmptyState } from '@/components/feedback';
import { SectionTitle } from '@/components/page';
import { SortableTh, Table, Td } from '@/components/table';
import { isRowClick } from '@/components/table/isRowClick';
import { StatGrid, StatTile } from '@/components/display';
import { useSession } from '@/features/session';
import type { Campaign, CreativeRow, SourceKey } from '@/types';
import { DailyTrendCard } from '../../components/DailyTrendCard';
import { MetricIcon } from '../../components/MetricIcon';
import { DailyMetricsTable } from '../../components/DailyMetricsTable';
import { buildDailyRows, totalDailyRow, type DailyRow } from '../../lib/dailyMetrics';
import { sourceMeta } from '../../lib/sources';

/** `overview`, or the id of the creative whose tab is open. */
type CreativeTab = string;

const pct = (v: number | null, d = 1) => (v == null ? EMPTY_VALUE : fmtPct(v, d));

/** The Creatives tab. Overview compares every creative over the whole flight;
 *  each creative then has its own tab with its day-by-day metrics. Which tab
 *  is open is the caller's (it lives in the URL), so a link — or a click on a
 *  creative elsewhere on the page — can open one directly. */
export function CreativesView({
  campaign: fullCampaign,
  source,
  selected: selectedId,
  onSelect: setTab,
}: {
  campaign: Campaign;
  source: SourceKey;
  selected: CreativeTab;
  onSelect: (tab: CreativeTab) => void;
}) {
  const { t } = useI18n();
  // A nightly source (ATK, NEXD) is complete only through yesterday, so each
  // creative shows just the days that source has — its days then add up to the
  // same flight as the Daily tab, instead of running a day further.
  const campaign = useMemo(
    () => scopeCreativesToSource(fullCampaign, source),
    [fullCampaign, source],
  );
  const meta = sourceMeta(campaign, source);
  // A stale or hand-edited id falls back to the overview.
  const tab = campaign.creatives.some((c) => c.id === selectedId) ? selectedId : 'overview';

  const totals = useMemo(
    () => new Map(campaign.creatives.map((c) => [c.id, totalDailyRow(c.daily, meta.measures)])),
    [campaign.creatives, meta.measures],
  );
  const flightImpressions = campaign.creatives.reduce((a, c) => a + c.impressions, 0);

  if (!flightImpressions) {
    return (
      <EmptyState
        icon={<ImageOff size={32} />}
        title={t('creatives.emptyTitle')}
        body={t('creatives.emptyBody')}
      />
    );
  }

  const selected = campaign.creatives.find((c) => c.id === tab);

  return (
    <div className="space-y-6">
      <Tabs
        onPage
        value={tab}
        onChange={setTab}
        groupLabel={t('creatives.title')}
        options={[
          { value: 'overview', label: t('creatives.tab.overview') },
          ...campaign.creatives.map((c) => ({ value: c.id, label: `${c.format} · ${c.mechanic}` })),
        ]}
      />
      {selected ? (
        <CreativeDetail
          campaign={campaign}
          creative={selected}
          total={totals.get(selected.id) ?? null}
          source={source}
        />
      ) : (
        <CreativesOverview
          campaign={campaign}
          totals={totals}
          flightImpressions={flightImpressions}
          onOpen={setTab}
        />
      )}
    </div>
  );
}

/** The campaign with every creative cut to the days `source` reports. */
function scopeCreativesToSource(campaign: Campaign, source: SourceKey): Campaign {
  const series = campaign.sources[source];
  if (!series) return campaign;
  const days = new Set(series.daily.map((d) => d.date));
  return {
    ...campaign,
    creatives: campaign.creatives.map((c) => {
      const daily = c.daily.filter((d) => days.has(d.date));
      return {
        ...c,
        daily,
        impressions: daily.reduce((a, d) => a + d.impressions, 0),
        ctaClicks: daily.reduce((a, d) => a + d.ctaClicks, 0),
      };
    }),
  };
}

type OverviewSortCol =
  | 'creative'
  | 'impressions'
  | 'share'
  | 'engagementRate'
  | 'ctr'
  | 'viewability'
  | 'clicks'
  | 'conversions'
  | 'mobile'
  | 'desktop';

type OverviewRow = { c: CreativeRow; row: DailyRow | null };

const OVERVIEW_SORT: Record<OverviewSortCol, (r: OverviewRow) => number | string | null | undefined> = {
  creative: (r) => `${r.c.format} ${r.c.name}`,
  impressions: (r) => r.c.impressions,
  share: (r) => r.c.impressions,
  engagementRate: (r) => r.row?.engagementRate,
  ctr: (r) => r.row?.ctr,
  viewability: (r) => r.row?.viewability,
  clicks: (r) => r.row?.clicks,
  conversions: (r) => r.row?.conversions,
  mobile: (r) => r.row?.mobile,
  desktop: (r) => r.row?.desktop,
};

function CreativesOverview({
  campaign,
  totals,
  flightImpressions,
  onOpen,
}: {
  campaign: Campaign;
  totals: Map<string, DailyRow | null>;
  flightImpressions: number;
  onOpen: (id: string) => void;
}) {
  const { t } = useI18n();
  const hasConversions = [...totals.values()].some((r) => r?.conversions != null);
  const hasDevices = [...totals.values()].some((r) => r?.mobile != null);
  // Each creative paired with its totals, so the sort re-reads when a source
  // with other measures changes the totals under unchanged creatives.
  const rows = useMemo(
    () => campaign.creatives.map((c) => ({ c, row: totals.get(c.id) ?? null })),
    [campaign.creatives, totals],
  );
  // Share is impressions over the flight total, so it orders like impressions.
  const { sorted, sort, onToggle } = useSortedRows<OverviewRow, OverviewSortCol>(rows, OVERVIEW_SORT);
  return (
    <Card>
      <SectionTitle hint={t('creatives.overviewHint')}>{t('creatives.title')}</SectionTitle>
      <Table>
        <thead>
          <tr>
            <SortableTh col="creative" sort={sort} onToggle={onToggle}>{t('detail.col.creative')}</SortableTh>
            <SortableTh col="impressions" align="right" sort={sort} onToggle={onToggle}>
              {t('daily.col.impressions')}
            </SortableTh>
            <SortableTh col="share" sort={sort} onToggle={onToggle}>{t('creatives.col.share')}</SortableTh>
            <SortableTh col="engagementRate" align="right" sort={sort} onToggle={onToggle}>
              {t('daily.col.engagementRate')}
            </SortableTh>
            <SortableTh col="ctr" align="right" sort={sort} onToggle={onToggle}>
              {t('daily.col.ctr')}
            </SortableTh>
            <SortableTh col="viewability" align="right" sort={sort} onToggle={onToggle}>
              {t('daily.col.viewability')}
            </SortableTh>
            <SortableTh col="clicks" align="right" sort={sort} onToggle={onToggle}>
              {t('daily.col.clicks')}
            </SortableTh>
            {hasConversions && (
              <SortableTh col="conversions" align="right" sort={sort} onToggle={onToggle}>
                {t('daily.col.conversions')}
              </SortableTh>
            )}
            {hasDevices && (
              <SortableTh col="mobile" align="right" sort={sort} onToggle={onToggle}>
                {t('daily.col.mobile')}
              </SortableTh>
            )}
            {hasDevices && (
              <SortableTh col="desktop" align="right" sort={sort} onToggle={onToggle}>
                {t('daily.col.desktop')}
              </SortableTh>
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ c, row }) => {
            const share = flightImpressions ? c.impressions / flightImpressions : 0;
            return (
              <tr
                key={c.id}
                className="cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-white/5"
                onClick={(e) => isRowClick(e) && onOpen(c.id)}
              >
                <Td>
                  <button
                    type="button"
                    onClick={() => onOpen(c.id)}
                    className="text-left font-medium text-brame-teal hover:underline dark:text-brame-lime"
                  >
                    {c.format}
                  </button>
                  <div className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">{c.name}</div>
                </Td>
                <Td align="right">{fmtInt(c.impressions)}</Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <ProgressBar value={share} size="sm" className="w-20" />
                    <span className="tnum text-xs text-gray-500 dark:text-gray-400">
                      {fmtPct(share, 0)}
                    </span>
                  </div>
                </Td>
                <Td align="right">{pct(row?.engagementRate ?? null)}</Td>
                <Td align="right">{pct(row?.ctr ?? null, 2)}</Td>
                <Td align="right">{pct(row?.viewability ?? null)}</Td>
                <Td align="right">{row?.clicks == null ? EMPTY_VALUE : fmtInt(row.clicks)}</Td>
                {hasConversions && (
                  <Td align="right">
                    {row?.conversions == null ? EMPTY_VALUE : fmtInt(row.conversions)}
                  </Td>
                )}
                {hasDevices && (
                  <Td align="right">{row?.mobile == null ? EMPTY_VALUE : fmtInt(row.mobile)}</Td>
                )}
                {hasDevices && (
                  <Td align="right">{row?.desktop == null ? EMPTY_VALUE : fmtInt(row.desktop)}</Td>
                )}
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}

function CreativeDetail({
  campaign,
  creative,
  total,
  source,
}: {
  campaign: Campaign;
  creative: CreativeRow;
  total: DailyRow | null;
  source: SourceKey;
}) {
  const { t } = useI18n();
  const { isInternal } = useSession();
  const meta = sourceMeta(campaign, source);
  const rows = useMemo(
    () => buildDailyRows(creative.daily, meta.measures),
    [creative.daily, meta.measures],
  );
  const sourceLabel = t(`connectors.source.${meta.key}`);

  return (
    <div className="space-y-6">
      <StatGrid columns={4}>
        <StatTile
          label={t('daily.col.impressions')}
          value={fmtInt(creative.impressions)}
          icon={<MetricIcon metric="impressions" />}
        />
        <StatTile
          label={t('daily.col.engagementRate')}
          value={pct(total?.engagementRate ?? null)}
          icon={<MetricIcon metric="engagementRate" />}
        />
        <StatTile
          label={t('daily.col.ctr')}
          value={pct(total?.ctr ?? null, 2)}
          icon={<MetricIcon metric="ctr" />}
        />
        <StatTile
          label={t('daily.col.viewability')}
          value={pct(total?.viewability ?? null)}
          icon={<MetricIcon metric="viewability" />}
        />
      </StatGrid>

      <DailyTrendCard rows={rows} title={t('creatives.chartTitle', { name: creative.format })} />

      <Card>
        <DailyMetricsTable
          title={t('creatives.detailTitle', { name: creative.format })}
          hint={
            isInternal
              ? t('creatives.detailHint', { name: creative.name, source: sourceLabel })
              : creative.name
          }
          rows={rows}
          total={total}
          sourceLabel={sourceLabel}
          fileName={`${slugify(campaign.name)}-${slugify(creative.format)}-daily-${meta.key}`}
        />
      </Card>
    </div>
  );
}
