import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, toQuery } from '@/features/discovery/filters';
import { parseListQuery, serializeListQuery } from './filterQuery';

// KAN-146: the list state lives in the URL so it can be shared and survives reload/back.
describe('restaurant list URL query', () => {
  it('parses an empty query to the defaults', () => {
    expect(parseListQuery({})).toEqual({ category: 'all', filters: DEFAULT_FILTERS });
  });

  // KAN-185 (D-191, contract note 55): the text search of the design lives in the URL too.
  it('keeps a trimmed text search as q, and drops an empty one', () => {
    expect(parseListQuery({ q: '  کباب ' })).toEqual({
      category: 'all',
      filters: DEFAULT_FILTERS,
      q: 'کباب',
    });
    expect(parseListQuery({ q: '   ' })).toEqual({ category: 'all', filters: DEFAULT_FILTERS });
    expect(serializeListQuery({ category: 'all', filters: DEFAULT_FILTERS, q: 'کباب' })).toEqual({
      q: 'کباب',
    });
    expect(parseListQuery({ q: 'x'.repeat(200) }).q).toHaveLength(80);
  });

  it('round-trips every filter', () => {
    const state = {
      category: 'kebab',
      filters: {
        sort: 'rating' as const,
        openNow: true,
        hasDiscount: true,
        tags: ['pizza', 'cafe'],
        minRating: 4.5,
      },
    };
    const query = serializeListQuery(state);
    expect(query).toEqual({
      cat: 'kebab',
      sort: 'rating',
      open: '1',
      disc: '1',
      tags: 'pizza,cafe',
      rating: '4.5',
    });
    expect(parseListQuery(query)).toEqual(state);
  });

  it('omits defaults so the URL stays short', () => {
    expect(serializeListQuery({ category: 'all', filters: DEFAULT_FILTERS })).toEqual({});
  });

  it('ignores unknown or malformed values', () => {
    const parsed = parseListQuery({ sort: 'cheapest', rating: 'abc', tags: ',,x,', open: 'yes', cat: '' });
    expect(parsed.filters).toEqual({ ...DEFAULT_FILTERS, tags: ['x'] });
    expect(parsed.category).toBe('all');
  });

  it("feeds the customer app's own toQuery (same result for the same filters)", () => {
    const { category, filters } = parseListQuery({ cat: 'c1', open: '1', sort: 'eta' });
    expect(toQuery(category, filters)).toEqual({ category: 'c1', sort: 'eta', openNow: true });
  });
});
