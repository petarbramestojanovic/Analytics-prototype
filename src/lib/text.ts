/** Lower-case and accent-free, so "müller" is found by "muller". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** "Does this text match what was typed" — the one search rule every list
 *  view's search box uses. Ignores case and accents; every word typed has to
 *  appear in one of the fields, in any order ("audi report" finds "Audi A3 —
 *  weekly report"). An empty query matches everything. */
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = fields.map((f) => (f ? fold(f) : '')).join('\n');
  return words.every((w) => text.includes(w));
}

/** A filesystem-safe, lower-case slug — for download names. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
