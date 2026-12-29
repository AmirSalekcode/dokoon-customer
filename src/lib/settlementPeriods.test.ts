import { closedPeriods } from './settlementPeriods';

const at = (day: string) => new Date(`${day}T10:00:00Z`);

describe('closedPeriods (D-265)', () => {
  it('closes on days 10, 20 and 30 and leaves the running period out', () => {
    // 8 Dey 1405
    expect(closedPeriods(at('2026-12-29'), 3)).toEqual([
      { from: '2026-12-12', to: '2026-12-21' }, // 21–30 Azar
      { from: '2026-12-02', to: '2026-12-11' }, // 11–20 Azar
      { from: '2026-11-22', to: '2026-12-01' }, // 1–10 Azar
    ]);
  });
  it('follows the Tehran day around midnight', () => {
    // 10 Dey is 2026-12-31; its midnight in Tehran is 20:30 UTC
    expect(closedPeriods(new Date('2026-12-31T20:29:00Z'), 1)[0].to).toBe('2026-12-21');
    expect(closedPeriods(new Date('2026-12-31T20:31:00Z'), 1)[0]).toEqual({
      from: '2026-12-22',
      to: '2026-12-31',
    });
  });
  it('gives day 31 to the next period', () => {
    // 11 Khordad 1405 is 2026-06-01; Ordibehesht has 31 days
    expect(closedPeriods(at('2026-06-01'), 2)).toEqual([
      { from: '2026-05-21', to: '2026-05-31' }, // 31 Ordibehesht – 10 Khordad
      { from: '2026-05-11', to: '2026-05-20' }, // 21–30 Ordibehesht
    ]);
    expect(closedPeriods(at('2026-05-21'), 1)[0].to).toBe('2026-05-20'); // on day 31 itself
  });
  it('ends with day 29 in a 29-day Esfand and day 30 in a leap year', () => {
    expect(closedPeriods(at('2027-03-21'), 1)[0]).toEqual({ from: '2027-03-12', to: '2027-03-20' });
    expect(closedPeriods(at('2025-03-21'), 1)[0]).toEqual({ from: '2025-03-11', to: '2025-03-20' });
  });
  it('has no gap and no overlap over ten years', () => {
    const list = closedPeriods(at('2031-04-01'), 360);
    for (let i = 0; i < list.length; i++) {
      const days = (Date.parse(list[i].to) - Date.parse(list[i].from)) / 86_400_000 + 1;
      expect(days).toBeGreaterThanOrEqual(9);
      expect(days).toBeLessThanOrEqual(11);
      if (i) expect(Date.parse(list[i - 1].from) - Date.parse(list[i].to)).toBe(86_400_000);
    }
  });
});
