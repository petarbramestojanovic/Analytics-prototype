import { useMemo, useState } from 'react';
import { compareValues, toggleSort, type SortState } from '@/lib/sort';

type SortValue = number | string | null | undefined;

/**
 * Column sorting for a plain table: give it the rows and, per sortable column,
 * how to read that column's value. Clicking a header calls `onToggle` (first
 * click highest-first, again to flip — the shared `toggleSort` rule). Rows with
 * no value for the column always sort last, in either direction. With no
 * initial sort the rows keep the order they arrived in.
 */
export function useSortedRows<T, K extends string>(
  rows: T[],
  accessors: Record<K, (row: T) => SortValue>,
  initial: SortState<K> | null = null,
) {
  const [sort, setSort] = useState<SortState<K> | null>(initial);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const read = accessors[sort.key];
    return [...rows].sort((a, b) => {
      const av = read(a);
      const bv = read(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = compareValues(av, bv);
      return sort.desc ? -cmp : cmp;
    });
    // `accessors` is a fresh object each render; the sort key and rows are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  // `SortableTh` wants a concrete state; "unsorted" is a key that matches no
  // column. Kept stable so it is safe to pass on as a pagination reset dep.
  const unsorted = useMemo(() => ({ key: '' as K, desc: false }), []);

  return {
    sorted,
    sort: sort ?? unsorted,
    onToggle: (key: K) => setSort((s) => toggleSort(s ?? unsorted, key)),
  };
}
