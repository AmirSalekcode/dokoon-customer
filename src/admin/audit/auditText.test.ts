import { auditDiff, auditValue } from './auditText';

describe('activity log before/after as text', () => {
  it('formats single values', () => {
    expect(auditValue(null)).toBe('—');
    expect(auditValue('')).toBe('—');
    expect(auditValue(2000000)).toBe('۲٬۰۰۰٬۰۰۰');
    expect(auditValue(true)).toBe('بله');
    expect(auditValue('0912***4567')).toBe('۰۹۱۲***۴۵۶۷');
    expect(auditValue(['a', 1])).toBe('a، ۱');
  });

  it('two objects → only the changed keys, before and after', () => {
    expect(
      auditDiff({ commissionPercent: 12, debtCap: 2000000 }, { commissionPercent: 10, debtCap: 2000000 }),
    ).toEqual([{ key: 'commissionPercent', before: '۱۲', after: '۱۰' }]);
    expect(auditDiff({ a: 1 }, { a: 1, b: 'x' })).toEqual([{ key: 'b', before: '—', after: 'x' }]);
  });

  it('plain values or a creation → one line', () => {
    expect(auditDiff('فعال', 'معلق')).toEqual([{ key: null, before: 'فعال', after: 'معلق' }]);
    expect(auditDiff(null, { name: 'جم' })).toEqual([{ key: null, before: '—', after: 'name: جم' }]);
  });

  it('markup in a value stays text', () => {
    expect(auditDiff('<img src=x onerror=window.__xss=true>', null)[0].before).toBe(
      '<img src=x onerror=window.__xss=true>',
    );
  });
});
