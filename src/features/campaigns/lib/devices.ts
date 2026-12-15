import type { Campaign, SourceSeries } from '@/types';

/**
 * Mobile vs. desktop split of a campaign's delivered impressions. Tablet counts
 * as Mobile (smartphone + tablet), so the split matches the Total/Mobile/
 * Desktop tabs and the device chart on Campaign Details — one rule everywhere.
 * The data keeps Tablet as its own row (`campaign.devices`); it is only folded
 * into Mobile when reading. Impressions-based, per the same "delivery" numbers
 * the rest of the app keys off — never a separate, unrelated device metric.
 */
export interface DeviceSplit {
  mobile: number;
  desktop: number;
}

/** Device rows that make up each of the two buckets. */
const isMobileRow = (d: Campaign['devices'][number]) => d.device !== 'Desktop';

export function deviceSplit(campaign: Campaign): DeviceSplit | null {
  const total = campaign.devices.reduce((sum, d) => sum + d.impressions, 0);
  if (!total) return null;
  const mobile = campaign.devices.filter(isMobileRow).reduce((sum, d) => sum + d.impressions, 0);
  return { mobile: mobile / total, desktop: (total - mobile) / total };
}

export interface DeviceBucket {
  device: 'Mobile' | 'Desktop';
  impressions: number;
  viewability: number;
}

/** The two device buckets the UI shows — Mobile (smartphone + tablet) and
 *  Desktop — with rates weighted by impressions. Pass the impressions the page
 *  is showing (the source's total) and each bucket is its share of that, so the
 *  chart adds up to the headline number and to the Mobile/Desktop tabs, which
 *  split the same total the same way. Without it, the device rows' own counts. */
export function deviceBuckets(campaign: Campaign, totalImpressions?: number): DeviceBucket[] {
  const split = deviceSplit(campaign);
  const make = (device: 'Mobile' | 'Desktop', rows: Campaign['devices']): DeviceBucket => ({
    device,
    impressions:
      totalImpressions != null && split
        ? Math.round(totalImpressions * (device === 'Mobile' ? split.mobile : split.desktop))
        : rows.reduce((sum, d) => sum + d.impressions, 0),
    viewability: weightedDeviceRate(rows, 'viewability'),
  });
  return [make('Mobile', campaign.devices.filter(isMobileRow)), make('Desktop', campaign.devices.filter((d) => !isMobileRow(d)))];
}

/** Impression-weighted average of a rate (viewability, engagementRate) across
 *  a set of device rows — used to fold Tablet into Mobile without just
 *  averaging the two rates unweighted. */
function weightedDeviceRate(
  rows: Campaign['devices'],
  metric: 'viewability' | 'engagementRate'
): number {
  const total = rows.reduce((sum, d) => sum + d.impressions, 0);
  if (!total) return 0;
  return rows.reduce((sum, d) => sum + d[metric] * d.impressions, 0) / total;
}

export type DeviceTab = 'total' | 'mobile' | 'desktop';

/**
 * Splits a source's own series by device for the Total/Mobile/Desktop tabs on
 * Campaign Details. There's no real per-day, per-device delivery in the mock
 * data, so volume metrics (impressions, plays, ctaClicks, uniqueUsers, conversions) are
 * scaled by that device's share of total impressions, while viewability
 * switches to the actual per-device rate already on `campaign.devices` rather
 * than just being scaled along with volume.
 * Engagement is only measured per creative, never per device, so on a device
 * tab there is no engagement rate or engagement count at all (`engagementRate`
 * is left out of the totals, which every reader treats as "not measured").
 * CTR and dwell/completion have no per-device breakdown to switch to, so
 * those rates carry over unchanged.
 */
export function scaleSeriesForDevice(series: SourceSeries, campaign: Campaign, tab: DeviceTab): SourceSeries {
  if (tab === 'total') return series;
  const split = deviceSplit(campaign);
  if (!split) return series;
  const share = tab === 'mobile' ? split.mobile : split.desktop;
  const rows = tab === 'mobile' ? campaign.devices.filter(isMobileRow) : campaign.devices.filter((d) => !isMobileRow(d));
  const viewability = weightedDeviceRate(rows, 'viewability');

  const daily = series.daily.map((d) => ({
    ...d,
    impressions: Math.round(d.impressions * share),
    viewable: Math.round(d.impressions * share * viewability),
    plays: Math.round(d.plays * share),
    engagements: 0,
    ctaClicks: Math.round(d.ctaClicks * share),
    uniqueUsers: Math.round(d.uniqueUsers * share),
    ...(d.conversions !== undefined && { conversions: Math.round(d.conversions * share) }),
  }));

  const scaledImpressions = series.totals.impressions != null ? Math.round(series.totals.impressions * share) : undefined;
  const totals: SourceSeries['totals'] = { ...series.totals };
  if (totals.impressions != null) totals.impressions = scaledImpressions;
  if (totals.viewable != null) totals.viewable = scaledImpressions != null ? Math.round(scaledImpressions * viewability) : undefined;
  if (totals.viewability != null) totals.viewability = viewability;
  if (totals.plays != null) totals.plays = Math.round(totals.plays * share);
  delete totals.engagementRate;
  if (totals.ctaClicks != null) totals.ctaClicks = Math.round(totals.ctaClicks * share);
  if (totals.uniqueUsers != null) totals.uniqueUsers = Math.round(totals.uniqueUsers * share);
  if (totals.conversions != null) totals.conversions = Math.round(totals.conversions * share);
  // ctr, avgDwell, completionRate: rates with no per-device breakdown to
  // switch to, so they carry over from the campaign's overall totals.

  return { totals, daily };
}
