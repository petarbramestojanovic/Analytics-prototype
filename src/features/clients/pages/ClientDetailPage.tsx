import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck, Users } from 'lucide-react';
import { paths } from '@/config/paths';
import { useI18n } from '@/i18n';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Pill } from '@/components/ui';
import { ErrorState, PageSkeleton } from '@/components/feedback';
import { NotFoundState, Page, PageHeader } from '@/components/page';
import { IndustryPill, SummaryTile } from '@/components/display';
import { TODAY } from '@/lib/clock';
import { ContextComparison } from '@/features/benchmarks';
import { buildPortfolioSummary, ChartCard, computePortfolioAlerts, PortfolioSummaryTiles, useCampaigns } from '@/features/campaigns';
import { useAlertThresholds } from '@/features/alerts';
import { useIndustryBenchmark } from '@/features/benchmarks';
import { reportScopeCompanyId, useEmailReports } from '@/features/reports';
import { useClientSeat } from '@/features/seats';
import { useCompanies } from '@/api/hooks/useOrganizations';
import { ClientAlertsCard } from '../components/ClientAlertsCard';
import { ClientCampaignsCard } from '../components/ClientCampaignsCard';
import { ClientReportsCard } from '../components/ClientReportsCard';

/**
 * The client profile the Clients directory links into — everything about one
 * tenant in one place (campaigns, alerts, users, scheduled reports). Separate
 * from the Seats page, which stays the cross-tenant seat-management screen.
 */
export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const { data: companies, isLoading: companiesLoading, isError: companiesError, refetch: refetchCompanies } = useCompanies();
  const { data: allCampaigns, isLoading: campaignsLoading, isError: campaignsError, refetch: refetchCampaigns } = useCampaigns();
  const { data: allReports } = useEmailReports();
  const { seat, members: users } = useClientSeat(id);
  const thresholds = useAlertThresholds();
  // This page only exists under /admin — a client never lands here — so
  // benchmarks (a cross-tenant construct) are always fetched.
  const benchmarks = useIndustryBenchmark(id, true);

  const company = companies?.find((c) => c.id === id);
  usePageTitle(company?.name);

  const campaigns = useMemo(() => (allCampaigns ?? []).filter((c) => c.companyId === id), [allCampaigns, id]);
  const reports = useMemo(
    () => (allReports ?? []).filter((r) => reportScopeCompanyId(r.scope, allCampaigns ?? []) === id),
    [allReports, allCampaigns, id]
  );
  const summary = useMemo(() => buildPortfolioSummary(campaigns, TODAY), [campaigns]);
  // Same standing check the portfolio Alerts page runs, pre-filtered to this
  // client's own campaigns — so a problem here can't read differently from
  // what the Alerts page already shows.
  const alerts = useMemo(() => computePortfolioAlerts(campaigns, thresholds), [campaigns, thresholds]);

  if (companiesLoading || campaignsLoading) return <PageSkeleton variant="dashboard" />;
  if (companiesError || campaignsError)
    return (
      <ErrorState
        onRetry={() => {
          refetchCompanies();
          refetchCampaigns();
        }}
      />
    );

  if (!company) {
    return (
      <NotFoundState
        title={t('companyDetail.notFoundTitle')}
        body={t('companyDetail.notFoundBody')}
        backTo={paths.clients}
        backLabel={t('companyDetail.backToClients')}
      />
    );
  }

  return (
    <Page>
      <PageHeader
        className="mb-5"
        back={{ to: paths.clients, label: t('companyDetail.back') }}
        title={company.name}
        badges={
          <>
            <IndustryPill industry={company.industry} />
            <Pill tone="teal" icon={<ShieldCheck size={10} />}>
              {t('companies.isolatedTenant')}
            </Pill>
          </>
        }
        subtitle={t('companies.summary', {
          users: users.length,
          campaigns: summary.campaignCount,
          live: summary.liveCount,
        })}
      />

      <PortfolioSummaryTiles
        summary={summary}
        extra={
          <Link to={paths.seats(seat?.id)}>
            <SummaryTile
              label={t('companyDetail.usersTitle')}
              value={String(users.length)}
              icon={<Users size={20} strokeWidth={1.75} />}
              className="transition-colors hover:border-brame-teal/40 dark:hover:border-brame-lime/40"
            />
          </Link>
        }
      />

      {/* The client against its industry and against KLEA. */}
      <ContextComparison companyId={company.id} isInternal className="mb-6" />

      <ClientCampaignsCard campaigns={campaigns} />
      <ClientAlertsCard alerts={alerts} campaigns={campaigns} />

      <ChartCard
        daily={summary.daily}
        emptyLabel={t('overview.trendEmpty')}
        title={t('companyDetail.trendTitle')}
        hint={t('companyDetail.trendHint')}
        frameBenchmark={benchmarks.frameBenchmark}
        industryBenchmark={benchmarks.industryBenchmark}
        industryLabel={benchmarks.industry}
      />

      <ClientReportsCard reports={reports} />
    </Page>
  );
}
