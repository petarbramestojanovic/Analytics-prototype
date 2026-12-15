/** The distinct values, sorted — the options of a filter dropdown. */
export const uniqueSorted = <T extends string>(values: Iterable<T>): T[] => [...new Set(values)].sort();
