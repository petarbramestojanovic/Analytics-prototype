import type { Campaign, DeliveryHealth } from '@/types';
import type { PillTone } from '@/components/ui';
import { primarySeries } from './sources';

export type { DeliveryHealth };

/**
 * Delivery has two separate reads, and they must not be confused:
 *  - the **percentage** is the current status — delivered impressions (the
 *    primary source's own count, same rule as everywhere else) ÷ what
 *    Salesforce booked;
 *  - the **colour** is the trend — `campaign.delivery.health`, the backend's
 *    judgement of that percentage against how much of the runtime has
 *    elapsed. 50% after day 5 of 10 is green; 50% on day 7 (target 70%) is
 *    not. The UI never derives the colour from the percentage alone.
 *    One rule is applied on top (`effectiveHealth`): behind the expected pace
 *    is never green, however slightly.
 */
export function deliveryPacing(campaign: Campaign): number | null {
  const series = primarySeries(campaign);
  if (!series?.totals.impressions || !campaign.salesforce.bookedImpressions) return null;
  return series.totals.impressions / campaign.salesforce.bookedImpressions;
}

/** Percentage points behind the expected pace at which delivery turns red. */
export const RED_GAP = 0.15;

/** The colour: on or ahead of the expected pace is green, behind it is yellow,
 *  and 15+ points behind is red (65% against an expected 67% is yellow, not
 *  green). Without an expected pace, the backend's verdict is used as is. */
export function effectiveHealth(
  health: DeliveryHealth | null,
  pacing: number | null,
  expectedPacing: number | null,
): DeliveryHealth | null {
  if (pacing == null || expectedPacing == null) return health;
  const gap = expectedPacing - pacing;
  return gap <= 0 ? 'good' : gap >= RED_GAP ? 'poor' : 'okay';
}

export const DELIVERY_HEALTH_TONE: Record<DeliveryHealth, PillTone> = {
  good: 'green',
  okay: 'amber',
  poor: 'red',
};

export const DELIVERY_HEALTH_BAR_CLASS: Record<DeliveryHealth, string> = {
  good: 'bg-green-500',
  okay: 'bg-amber-400',
  poor: 'bg-red-500',
};

const HEALTH_RANK: Record<DeliveryHealth, number> = { poor: 0, okay: 1, good: 2 };

/** What the delivery column sorts on: the status first (Behind < Slightly
 *  behind < On track), then how far ahead of the expected pace within it.
 *  Ascending therefore lists the worst campaigns first; no delivery reads last. */
export function deliverySortValue(campaign: Campaign): number {
  const pacing = deliveryPacing(campaign);
  if (pacing == null) return 100;
  const { health, expectedPacing } = campaign.delivery;
  const status = effectiveHealth(health, pacing, expectedPacing);
  return (status ? HEALTH_RANK[status] : 3) * 10 + (expectedPacing != null ? pacing - expectedPacing : pacing);
}
