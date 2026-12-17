import { paths } from '@/config/paths';
import { useI18n } from '@/i18n';
import { DEFAULT_PAGE_SIZE, usePagination } from '@/hooks/usePagination';
import { useSortedRows } from '@/hooks/useSortedRows';
import { Pill, Tooltip } from '@/components/ui';
import { Pagination, SortableTh, Table, Td } from '@/components/table';
import { DeltaValue, TextLink } from '@/components/display';
import type { AlertLogRow } from '../lib/alertLog';

type SortCol = 'campaign' | 'company' | 'rule' | 'comparing' | 'metric' | 'delta' | 'read';

/** With `paginated`, the table pages the whole list itself — so a sort orders
 *  every row, not just the page on screen. */
export function AlertLogTable({
  rows,
  paginated = false,
}: {
  rows: AlertLogRow[];
  paginated?: boolean;
}) {
  const { t } = useI18n();
  const { sorted, sort, onToggle } = useSortedRows<AlertLogRow, SortCol>(rows, {
    campaign: (r) => r.campaignName,
    company: (r) => r.companyName,
    rule: (r) => r.ruleLabel,
    comparing: (r) => r.detail,
    metric: (r) => t(`metric.${r.metric}.label`),
    delta: (r) => r.delta,
    // Investigate outranks watch, so the first click puts the urgent ones on top.
    read: (r) => (r.severity === 'investigate' ? 1 : 0),
  });
  const { paged, pagination } = usePagination(sorted, DEFAULT_PAGE_SIZE, [
    rows,
    sort.key,
    sort.desc,
  ]);
  const shown = paginated ? paged : sorted;
  return (
    <>
      <Table className="px-5">
        <thead>
          <tr>
            <SortableTh col="campaign" sort={sort} onToggle={onToggle}>
              {t('alerts.col.campaign')}
            </SortableTh>
            <SortableTh col="company" sort={sort} onToggle={onToggle}>
              {t('alerts.col.company')}
            </SortableTh>
            <SortableTh col="rule" sort={sort} onToggle={onToggle}>
              {t('alerts.col.rule')}
            </SortableTh>
            <SortableTh col="comparing" sort={sort} onToggle={onToggle}>
              {t('alerts.col.comparing')}
            </SortableTh>
            <SortableTh col="metric" sort={sort} onToggle={onToggle}>
              {t('alerts.col.metric')}
            </SortableTh>
            <SortableTh col="delta" align="right" sort={sort} onToggle={onToggle}>
              {t('alerts.col.delta')}
            </SortableTh>
            <SortableTh col="read" sort={sort} onToggle={onToggle}>
              {t('alerts.col.read')}
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.key}>
              <Td>
                <TextLink to={paths.alert(row.key)} variant="record">
                  {row.campaignName}
                </TextLink>
              </Td>
              <Td className="text-gray-500 dark:text-gray-400">{row.companyName}</Td>
              <Td className="text-gray-500 dark:text-gray-400">{row.ruleLabel}</Td>
              <Td>
                <span className="inline-flex items-center gap-1.5">
                  {row.detail}
                  {row.cadenceGap && <Tooltip text={t('alerts.cadenceGapNote')} />}
                </span>
              </Td>
              <Td>{t(`metric.${row.metric}.label`)}</Td>
              <Td align="right">
                <DeltaValue
                  delta={row.delta}
                  severity={row.severity}
                  unit={row.deltaKind ?? 'pct'}
                />
              </Td>
              <Td>
                <Pill tone={row.severity === 'watch' ? 'amber' : 'red'}>
                  {t(`detail.read.${row.severity}`)}
                </Pill>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {paginated && (
        <div className="p-5 pt-4">
          <Pagination {...pagination} />
        </div>
      )}
    </>
  );
}
