import { QueryClient } from '@tanstack/react-query';
import type { BenchmarkScope, Dimension } from '@/features/benchmarks/lib/benchmarks';
import type { PoolScope } from '@/types/benchmark';

// staleTime is deliberately generous — the RFC's dashboard reads are
// pull-based (nightly sync + manual refresh), not push/real-time, so nothing
// here should silently refetch on window focus the way a live feed would.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

/**
 * Every query key in the app. Each entity has an `all` root, and every more
 * specific key starts with it — so invalidating `queryKeys.x.all` refreshes
 * every list and detail query for that entity at once.
 */
export const queryKeys = {
  campaigns: {
    all: ['campaigns'] as const,
    detail: (id: string) => ['campaigns', id] as const,
  },
  companies: { all: ['companies'] as const },
  accounts: { all: ['accounts'] as const },
  seats: { all: ['seats'] as const },
  seatMembers: {
    all: ['seatMembers'] as const,
    bySeat: (seatId?: string) => ['seatMembers', seatId ?? 'all'] as const,
  },
  apiKeys: {
    all: ['apiKeys'] as const,
    bySeat: (seatId: string) => ['apiKeys', seatId] as const,
  },
  emailReports: { all: ['emailReports'] as const },
  reportRuns: { all: ['reportRuns'] as const },
  inbox: { all: ['inbox'] as const },
  benchmarks: {
    all: ['benchmarks'] as const,
    // `who` is set for an agency or client seat, whose reads are cut down to its own data.
    byDimension: (dimension: Dimension, scope?: BenchmarkScope, who?: PoolScope) =>
      ['benchmarks', dimension, scope ?? null, who ?? null] as const,
    group: (dimension: Dimension, key: string, who?: PoolScope) =>
      ['benchmarks', dimension, 'group', key, who ?? null] as const,
    pool: (who?: PoolScope) => ['benchmarks', 'pool', who ?? null] as const,
    creatives: (who?: PoolScope) => ['benchmarks', 'creatives', who ?? null] as const,
    context: (companyId: string, includeBrame: boolean, who?: PoolScope) =>
      ['benchmarks', 'context', companyId, includeBrame, who ?? null] as const,
  },
  syncRuns: { all: ['syncRuns'] as const },
};
