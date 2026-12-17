import { QueryClient } from '@tanstack/react-query';
import type { BenchmarkScope, Dimension } from '@/features/benchmarks/lib/benchmarks';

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
    // `accountId` is set for an agency seat, whose reads are cut down to its own bookings.
    byDimension: (dimension: Dimension, scope?: BenchmarkScope, accountId?: string) =>
      ['benchmarks', dimension, scope ?? null, accountId ?? null] as const,
    group: (dimension: Dimension, key: string, accountId?: string) =>
      ['benchmarks', dimension, 'group', key, accountId ?? null] as const,
    pool: (accountId?: string) => ['benchmarks', 'pool', accountId ?? null] as const,
    creatives: (accountId?: string) => ['benchmarks', 'creatives', accountId ?? null] as const,
    context: (companyId: string, includeBrame: boolean) => ['benchmarks', 'context', companyId, includeBrame] as const,
  },
  syncRuns: { all: ['syncRuns'] as const },
};
