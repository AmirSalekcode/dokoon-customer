import { nextSort, patchListQuery, readListQuery, writeListQuery, type ListQueryConfig } from './listQuery';

const CONFIG: ListQueryConfig = { sortable: ['name', 'total'], filters: { status: ['open', 'closed'] } };
const read = (qs: string) => readListQuery(new URLSearchParams(qs), CONFIG);

describe('list query ↔ URL', () => {
  it('defaults when the URL is empty, and writes nothing for defaults', () => {
    const q = read('');
    expect(q).toEqual({ page: 1, size: 20, sort: null, dir: 'asc', q: '', filters: {} });
    expect(writeListQuery(q, CONFIG)).toBe('');
  });

  it('round-trips a full state', () => {
    const qs = 'q=%D9%BE%DB%8C%D8%AA%D8%B2%D8%A7&status=open&sort=total&dir=desc&size=50&page=3';
    const q = read(qs);
    expect(q).toEqual({
      page: 3,
      size: 50,
      sort: 'total',
      dir: 'desc',
      q: 'پیتزا',
      filters: { status: 'open' },
    });
    expect(writeListQuery(q, CONFIG)).toBe(qs);
    expect(read(writeListQuery(q, CONFIG))).toEqual(q);
  });

  it('reads Persian digits in the page number', () => {
    expect(read('page=۴').page).toBe(4);
  });

  it.each([
    ['page=-2', { page: 1 }],
    ['page=abc', { page: 1 }],
    ['size=7', { size: 20 }],
    ['sort=password', { sort: null }],
    ['dir=desc', { dir: 'asc' }],
    ['status=<script>', { filters: {} }],
    ['other=1', { filters: {} }],
  ])('ignores an unknown or bad value: %s', (qs, expected) => {
    expect(read(qs)).toMatchObject(expected);
  });

  it('trims and caps the search text', () => {
    expect(read(`q=${'  a'.repeat(80)}`).q.length).toBe(100);
  });

  it('any change except the page goes back to page 1', () => {
    const q = read('page=3');
    expect(patchListQuery(q, { q: 'x' }).page).toBe(1);
    expect(patchListQuery(q, { filters: { status: 'closed' } }).page).toBe(1);
    expect(patchListQuery(q, { page: 4 }).page).toBe(4);
  });

  it('a header cycles ascending → descending → server order', () => {
    const q = read('');
    const a = { ...q, ...nextSort(q, 'name') };
    expect(a).toMatchObject({ sort: 'name', dir: 'asc' });
    const b = { ...a, ...nextSort(a, 'name') };
    expect(b).toMatchObject({ sort: 'name', dir: 'desc' });
    expect(nextSort(b, 'name')).toEqual({ sort: null, dir: 'asc' });
    expect(nextSort(b, 'total')).toEqual({ sort: 'total', dir: 'asc' });
  });
});
