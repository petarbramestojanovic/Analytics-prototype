import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { useSession } from '@/features/session';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { usePersistentState } from '@/hooks/usePersistentState';
import { useListFilters } from '@/hooks/useListFilters';
import { ALL, parseSelection } from '@/lib/selection';
import { useI18n } from '@/i18n';
import { TODAY_ISO } from '@/lib/clock';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Tabs } from '@/components/ui';
import { FilterSelect, PeriodPicker, ToolbarResetButton } from '@/components/page';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback';
import { Page, PageHeader } from '@/components/page';
import { useBenchmarkCreatives, useBenchmarkPool } from '@/api/hooks/useBenchmarks';
import { useBenchmarkPeriod } from '../hooks/useBenchmarkPeriod';
import { useSliceDims } from '../hooks/useSliceDims';
import { BenchmarkViewTabs } from '../components/BenchmarkViewTabs';
import { CampaignAutocomplete } from '../components/CampaignAutocomplete';
import { CompareCharts } from '../components/CompareCharts';
import { CompareMatrix } from '../components/CompareMatrix';
import { CrossMarket } from '../components/CrossMarket';
import { ViewsMenu } from '../components/ViewsMenu';
import { MechanicsView } from '../components/MechanicsView';
import type { BenchmarkCampaign } from '@/types';
import type { DateRange } from '@/lib/dateRange';
import type { BenchmarkView } from '../lib/benchmarkView';
import {
  SLICE_DIMS,
  sliceKey,
  type BenchmarkScope,
  sliceLabel,
  type SliceDim,
  type SlicePart,
} from '../lib/benchmarks';
import { bucketName } from '../lib/compareLabels';
import {
  campaignSubjects,
  campaignsWhere,
  findCampaign,
  findSegment,
  parseSubjectKind,
  SUBJECT_KINDS,
  type SubjectKind,
} from '../lib/compareSubject';
import {
  columnUsesDim,
  defaultCharts,
  defaultColumns,
  DEFAULT_SUBJECT,
  defaultCrossMarket,
  defaultState,
  sanitizeState,
  type CompareState,
  type SubjectState,
} from '../lib/compareViews';

type PoolView = Extract<BenchmarkView, 'compare' | 'mechanics'>;

/** The Compare and Mechanics views of the Benchmarks page — both Klea-internal
 *  (the route already is). Each reads only what it needs: the campaign pool for
 *  the matrix, the creatives (size + mechanic) for the mechanics. */
export function BenchmarkPoolView({ view }: { view: PoolView }) {
  const { t } = useI18n();
  const { isInternal } = useSession();
  usePageTitle(t('benchmarks.title'));

  return view === 'compare' ? (
    <Page>
      <PageHeader title={t('benchmarks.title')} subtitle={t(isInternal ? 'benchmarks.subtitle.compare' : 'benchmarks.subtitle.compareOwn')} />
      <CompareBody />
    </Page>
  ) : (
    <MechanicsPage />
  );
}

/** Mechanics is the one pool view a period applies to: it averages over every
 *  creative, so it follows the same period picker as Rankings. (Compare is about
 *  one campaign or segment, whose flights have fixed dates.) */
function MechanicsPage() {
  const { t } = useI18n();
  const { filters, setFilter, range, scope } = useBenchmarkPeriod();
  const { data: creatives } = useBenchmarkCreatives();
  // Every calendar year the creatives ran in up to now, newest first, for one-click years.
  const years = useMemo(() => {
    const ys = new Set<number>();
    const thisYear = Number(TODAY_ISO.slice(0, 4));
    for (const c of creatives ?? []) {
      for (let y = Number(c.flightStart.slice(0, 4)); y <= Math.min(Number(c.flightEnd.slice(0, 4)), thisYear); y++) ys.add(y);
    }
    return [...ys].sort((a, b) => b - a);
  }, [creatives]);
  return (
    <Page>
      <PageHeader
        title={t('benchmarks.title')}
        subtitle={t('benchmarks.subtitle.mechanics')}
        actions={
          <PeriodPicker
            years={years}
            allowAll
            align="end"
            showYoy={false}
            filters={filters}
            range={range}
            onChange={setFilter}
          />
        }
      />
      <BenchmarkViewTabs view="mechanics" />
      <MechanicsBody scope={scope} range={range} />
    </Page>
  );
}

/** The newest campaign that has every metric measured, so the first view is a
 *  full one rather than a row of dashes. */
const defaultCampaign = (pool: BenchmarkCampaign[]) => {
  const newest = [...pool].sort((a, b) => b.flightStart.localeCompare(a.flightStart));
  return (
    newest.find((c) => c.ctr !== null && c.viewability !== null && c.engagementRate !== null) ??
    newest[0] ??
    null
  );
};

/** What is being compared — kept in the URL (a link opens the same comparison)
 *  and in localStorage (leaving the page or reloading brings it back). A
 *  segment's cuts use the cut's own name as the key, so `market=DE,AT` is Germany
 *  and Austria together; `all` = no narrowing, as on the Campaigns list. */
const SUBJECT_DEFAULTS = { ...DEFAULT_SUBJECT, kind: 'campaign' as string };
// `client` and `industry` are what links from before segments carry.
const SUBJECT_ALLOWED = { kind: ['campaign', 'segment', 'client', 'industry'] };

function CompareBody() {
  const { t } = useI18n();
  const { data: pool, isLoading, isError, refetch } = useBenchmarkPool();
  const { filters, setFilter } = useListFilters(
    STORAGE_KEYS.benchmarkSubject,
    SUBJECT_DEFAULTS,
    SUBJECT_ALLOWED,
  );
  const [state, setState] = usePersistentState<CompareState>(
    STORAGE_KEYS.benchmarkCompare,
    defaultState,
    { parse: (raw) => sanitizeState(JSON.parse(raw)), serialize: (v) => JSON.stringify(v) },
  );

  const kind = parseSubjectKind(filters.kind);
  const sliceDims = useSliceDims();
  // Columns cut along a dimension this seat can't use stay in the saved view but
  // aren't drawn (a client's "by client" column would only repeat the page).
  const unusedDims = SLICE_DIMS.filter((d) => !sliceDims.includes(d));
  const shownColumns = state.columns.filter((c) => !columnUsesDim(c, unusedDims));
  const hiddenColumns = state.columns.filter((c) => columnUsesDim(c, unusedDims));
  const cuts: SlicePart[] = sliceDims.flatMap((dim) =>
    filters[dim] === ALL ? [] : [{ dim, value: filters[dim] }],
  );

  const campaignOptions = useMemo(
    () =>
      campaignSubjects(pool ?? [])
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((x) => ({
          value: x.id,
          label: x.name,
          description: `${x.subtitle} · ${x.campaigns[0].market}`,
        })),
    [pool],
  );

  if (isLoading || isError || !pool || pool.length === 0) {
    return (
      <>
        <BenchmarkViewTabs view="compare" />
        {isLoading ? (
          <PageSkeleton variant="list" />
        ) : isError || !pool ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <EmptyState
            icon={<BarChart3 size={32} />}
            title={t('benchmarks.empty.title')}
            body={t('benchmarks.empty.body')}
          />
        )}
      </>
    );
  }

  // Without a (valid) campaign, the newest complete one is shown.
  const subject =
    kind === 'campaign'
      ? (findCampaign(pool, filters.campaign) ??
        findCampaign(pool, defaultCampaign(pool)?.id ?? null))
      : findSegment(pool, cuts);

  // What a saved view remembers: the campaign actually on screen (even when it
  // is the default one), or the segment's cuts.
  const currentSubject: SubjectState = {
    kind,
    campaign: subject?.kind === 'campaign' ? subject.id : filters.campaign,
    industry: filters.industry,
    market: filters.market,
    client: filters.client,
    account: filters.account,
  };
  const pickCampaign = (id: string) => setFilter({ campaign: id });
  // One bucket per cut: a column is one combination (Automotive × DE), never a mix.
  const setCut = (dim: SliceDim, value: string) => setFilter({ [dim]: value });
  const switchKind = (to: SubjectKind) => {
    // A first visit to Segment starts from the client with the most campaigns,
    // so there is a real sample to show; clear it to compare against all of KLEA.
    if (to === 'segment' && !cuts.length && filters.kind === 'campaign') {
      const counts = new Map<string, number>();
      for (const c of pool) counts.set(c.companyId, (counts.get(c.companyId) ?? 0) + 1);
      const [biggest] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
      setFilter({ kind: to, ...(biggest && { client: biggest }) });
      return;
    }
    setFilter({ kind: to });
  };

  /** Options for one cut: the values among campaigns that match the other cuts —
   *  so a combination is never a dead end — keeping the current pick. */
  const cutOptions = (dim: SliceDim) => {
    const others = cuts.filter((c) => c.dim !== dim);
    const labels = new Map<string, string | null>();
    for (const c of campaignsWhere(pool, others)) labels.set(sliceKey(c, dim), sliceLabel(c, dim));
    return [...labels]
      .map(([value, label]) => ({ value, label: bucketName(t, label) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  };

  // What the matrix is about. It lives in the matrix's own header and feeds
  // only the matrix — the charts and the cross-market view below stand alone.
  const subjectPicker = (
    <>
      <Tabs
        value={kind}
        onChange={switchKind}
        groupLabel={t('cmp.subject.label')}
        options={SUBJECT_KINDS.map((value) => ({ value, label: t(`cmp.subject.${value}`) }))}
      />
      {kind === 'campaign' ? (
        <CampaignAutocomplete
          value={subject?.id ?? null}
          onChange={pickCampaign}
          options={campaignOptions}
          label={t('cmp.subject.campaign')}
          placeholder={t('cmp.subject.placeholder.campaign')}
          noneLabel={t('cmp.subject.none.campaign')}
        />
      ) : (
        <>
          {sliceDims.map((dim) => (
            <FilterSelect
              key={dim}
              className="w-48"
              value={parseSelection(filters[dim])[0] ?? ALL}
              onChange={(v) => setCut(dim, v)}
              allLabel={t(`cmp.segment.any.${dim}`)}
              options={cutOptions(dim)}
            />
          ))}
          <ToolbarResetButton
            active={cuts.length > 0}
            onReset={() => setFilter({ industry: ALL, market: ALL, client: ALL, account: ALL })}
            label={t('cmp.segment.reset')}
          />
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {subject
              ? t('cmp.matrix.sampleValue', { n: subject.campaigns.length })
              : t('cmp.segment.none')}
          </span>
        </>
      )}
    </>
  );

  return (
    <>
      <BenchmarkViewTabs
        view="compare"
        actions={
          <ViewsMenu
            views={state.views}
            onLoad={(v) => {
              setState((s) => ({
                ...s,
                columns: v.columns,
                charts: v.charts,
                crossMarket: v.crossMarket ?? s.crossMarket,
              }));
              // The view is about something — bring that back too.
              if (v.subject) setFilter(v.subject);
            }}
            onSave={(name) =>
              setState((s) => ({
                ...s,
                views: [
                  ...s.views,
                  {
                    id: `v-${Date.now().toString(36)}`,
                    name,
                    subject: currentSubject,
                    columns: s.columns,
                    charts: s.charts,
                    crossMarket: s.crossMarket,
                  },
                ],
              }))
            }
            onDelete={(id) =>
              setState((s) => ({ ...s, views: s.views.filter((v) => v.id !== id) }))
            }
            onReset={() => {
              setState((s) => ({
                ...s,
                columns: defaultColumns(),
                charts: defaultCharts(),
                crossMarket: defaultCrossMarket(),
              }));
              setFilter(DEFAULT_SUBJECT);
            }}
          />
        }
      />
      <div className="space-y-6">
        <CompareMatrix
          pool={pool}
          subject={subject}
          columns={shownColumns}
          onChange={(columns) => setState((s) => ({ ...s, columns: [...columns, ...hiddenColumns] }))}
          toolbar={subjectPicker}
        />
        <CompareCharts
          pool={pool}
          charts={state.charts}
          expandable
          onChange={(charts) => setState((s) => ({ ...s, charts }))}
        />
        <CrossMarket
          pool={pool}
          config={state.crossMarket}
          onChange={(crossMarket) => setState((s) => ({ ...s, crossMarket }))}
        />
      </div>
    </>
  );
}

function MechanicsBody({ scope, range }: { scope: BenchmarkScope; range: DateRange }) {
  const { t } = useI18n();
  const { data: creatives, isLoading, isError, refetch } = useBenchmarkCreatives();
  if (isLoading) return <PageSkeleton variant="list" />;
  if (isError || !creatives) return <ErrorState onRetry={() => refetch()} />;
  if (creatives.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 size={32} />}
        title={t('benchmarks.empty.title')}
        body={t('benchmarks.empty.body')}
      />
    );
  }
  return <MechanicsView creatives={creatives} scope={scope} periodEnd={range.end} />;
}
