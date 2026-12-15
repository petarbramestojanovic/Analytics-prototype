import { describe, expect, it } from 'vitest';
import { matchesQuery } from './text';

describe('matchesQuery', () => {
  it('matches everything on an empty query', () => expect(matchesQuery('  ', 'anything')).toBe(true));
  it('ignores case and accents', () => expect(matchesQuery('MULLER', 'Müller Performance')).toBe(true));
  it('needs every word, in any order, across the fields', () => {
    expect(matchesQuery('audi weekly', 'Weekly report', 'Audi A3')).toBe(true);
    expect(matchesQuery('audi monthly', 'Weekly report', 'Audi A3')).toBe(false);
  });
  it('skips empty fields', () => expect(matchesQuery('x', null, undefined, 'x-ray')).toBe(true));
});
