import { describe, expect, it } from 'vitest';
import { fetchBenchmarkContext, fetchBenchmarkCreatives, fetchBenchmarkPool } from './store';

describe('benchmark pool scoping', () => {
  it('gives internal seats the whole pool', async () => {
    const pool = await fetchBenchmarkPool();
    expect(new Set(pool.map((c) => c.companyId)).size).toBeGreaterThan(1);
  });

  it('cuts a client down to its own company — never another client', async () => {
    const all = await fetchBenchmarkPool();
    const companyId = all[0].companyId;
    const own = await fetchBenchmarkPool({ companyId });
    expect(own.length).toBeGreaterThan(0);
    expect(own.length).toBeLessThan(all.length);
    expect(own.every((c) => c.companyId === companyId)).toBe(true);
  });

  it('cuts an agency down to the campaigns it booked', async () => {
    const all = await fetchBenchmarkPool();
    const accountId = all.find((c) => c.accountId)!.accountId!;
    const own = await fetchBenchmarkPool({ accountId });
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((c) => c.accountId === accountId)).toBe(true);
  });

  it('scopes creatives to the same campaigns as the pool', async () => {
    const all = await fetchBenchmarkPool();
    const companyId = all[0].companyId;
    const own = await fetchBenchmarkPool({ companyId });
    const ownIds = new Set(own.map((c) => c.id.replace(/^bm-live-/, '')));
    const creatives = await fetchBenchmarkCreatives({ companyId });
    expect(creatives.length).toBeGreaterThan(0);
    expect(creatives.every((c) => ownIds.has(c.campaignId))).toBe(true);
  });

  it("builds a client's industry bar from its own campaigns only", async () => {
    const all = await fetchBenchmarkPool();
    const companyId = all[0].companyId;
    const open = await fetchBenchmarkContext(companyId, false);
    const own = await fetchBenchmarkContext(companyId, false, { companyId });
    // Open: other clients in the industry feed the average. Scoped: only this client does.
    expect(own.industry.ctr?.n).toBe(own.client.ctr?.n);
    expect(open.industry.ctr?.n ?? 0).toBeGreaterThan(own.industry.ctr?.n ?? 0);
  });
});
