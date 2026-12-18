import { useMemo } from 'react';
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
import type { PoolScope } from '@/types/benchmark';
import type { BenchmarkScope, Dimension } from '@/features/benchmarks/lib/benchmarks';

/** An agency or client seat reads the same benchmark data as everyone, cut down
 *  to the campaigns it booked / owns; internal seats get `undefined` and read
 *  it all. Memoised so the query key stays stable between renders. */
function usePoolScope(): PoolScope | undefined {
  const { seatCategory, accountId, companyId } = useSession();
  return useMemo(() => {
    if (seatCategory === 'account') return { accountId };
    if (seatCategory === 'client') return { companyId };
    return undefined;
  }, [seatCategory, accountId, companyId]);
}

export function useBenchmarks(dimension: Dimension, enabled = true, scope?: BenchmarkScope) {
  const who = usePoolScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.byDimension(dimension, scope, who),
    queryFn: () => fetchBenchmarks(dimension, scope, who),
    enabled,
    // Switching Industry/Client/Market swaps the query key entirely, so
    // without this the whole page (chart, table, filter bar) would unmount
    // to a bare "Loading…" on every click instead of just refreshing in place.
    placeholderData: keepPreviousData,
  });
}

export function useBenchmarkGroup(dimension: Dimension, key?: string) {
  const who = usePoolScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.group(dimension, key ?? '', who),
    queryFn: () => fetchBenchmarkGroup(dimension, key!, who),
    enabled: !!key,
  });
}

/** The whole benchmark pool, for the Compare and Mechanics views. Internal
 *  seats only — pass `enabled: false` for anyone else and it never runs. */
export function useBenchmarkPool(enabled = true) {
  const who = usePoolScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.pool(who),
    queryFn: () => fetchBenchmarkPool(who),
    enabled,
  });
}

/** One client against its industry — and against KLEA only for Klea seats.
 *  For an agency or client seat the "industry" is its own campaigns in it. */
export function useBenchmarkContext(companyId: string | undefined, includeBrame: boolean) {
  const who = usePoolScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.context(companyId ?? '', includeBrame, who),
    queryFn: () => fetchBenchmarkContext(companyId!, includeBrame, who),
    enabled: !!companyId,
  });
}

/** The creatives behind the pool, for the Mechanics view — scoped like the pool. */
export function useBenchmarkCreatives(enabled = true) {
  const who = usePoolScope();
  return useQuery({
    queryKey: queryKeys.benchmarks.creatives(who),
    queryFn: () => fetchBenchmarkCreatives(who),
    enabled,
  });
}
