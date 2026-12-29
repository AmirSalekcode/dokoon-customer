import { closedWeeks } from './weeks';

describe('closedWeeks', () => {
  it('starts on Saturday and leaves the running week out', () => {
    // Tuesday 2026-12-29 → the week that ended on Friday the 25th
    expect(closedWeeks(new Date('2026-12-29T10:00:00Z'), 2)).toEqual([
      { from: '2026-12-19', to: '2026-12-25' },
      { from: '2026-12-12', to: '2026-12-18' },
    ]);
  });
  it('follows the Tehran day around midnight', () => {
    // Friday 21:00 UTC is already Saturday in Tehran
    expect(closedWeeks(new Date('2026-12-25T21:00:00Z'), 1)[0].from).toBe('2026-12-19');
    expect(closedWeeks(new Date('2026-12-25T10:00:00Z'), 1)[0].from).toBe('2026-12-12');
  });
});
