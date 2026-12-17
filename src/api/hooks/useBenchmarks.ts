import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fetchBenchmarkContext,
  fetchBenchmarkCreatives,
  fetchBenchmarkGroup,
  fetchBenchmarkPool,
  fetchBenchmarks,
  queryKeys,
} from '@/api';
import { useSession } from '@/features/session';
import type { BenchmarkScope, Dimension } from '@/features/benchmarks/lib/benchmarks';

/** An agency seat reads the same benchmark data as everyone, cut down to the
 *  campaigns it booked; internal seats get `undefined` and read it all. */
function useAccountScope(): string | undefined {
  const { seatCategory, accountId } = useSession();
  return seatCategory === 'account' ? accountId : undefined;
}

export function useBenchmarks(dimension: Dimension, enabled = true, scope?: BenchmarkScope) {
  const accountId = useAccountScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.byDimension(dimension, scope, accountId),
    queryFn: () => fetchBenchmarks(dimension, scope, accountId),
    enabled,
    // Switching Industry/Client/Market swaps the query key entirely, so
    // without this the whole page (chart, table, filter bar) would unmount
    // to a bare "Loading…" on every click instead of just refreshing in place.
    placeholderData: keepPreviousData,
  });
}

export function useBenchmarkGroup(dimension: Dimension, key?: string) {
  const accountId = useAccountScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.group(dimension, key ?? '', accountId),
    queryFn: () => fetchBenchmarkGroup(dimension, key!, accountId),
    enabled: !!key,
  });
}

/** The whole benchmark pool, for the Compare and Mechanics views. Internal
 *  seats only — pass `enabled: false` for anyone else and it never runs. */
export function useBenchmarkPool(enabled = true) {
  const accountId = useAccountScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.pool(accountId),
    queryFn: () => fetchBenchmarkPool(accountId),
    enabled,
  });
}

/** One client against its industry — and against KLEA only for Klea seats.
 *  The one benchmark read a client or account seat is allowed. */
export function useBenchmarkContext(companyId: string | undefined, includeBrame: boolean) {
  return useQuery({
    queryKey: queryKeys.benchmarks.context(companyId ?? '', includeBrame),
    queryFn: () => fetchBenchmarkContext(companyId!, includeBrame),
    enabled: !!companyId,
  });
}

/** The creatives behind the pool, for the Mechanics view — scoped like the pool. */
export function useBenchmarkCreatives(enabled = true) {
  const accountId = useAccountScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.creatives(accountId),
    queryFn: () => fetchBenchmarkCreatives(accountId),
    enabled,
  });
}
