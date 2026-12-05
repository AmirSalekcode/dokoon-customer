import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { createPanelApi } from '../api/client';
import { db } from '../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../mocks/handlers';
import { dayError, dayRanges, nextRange, normalizeWeek, useHours, withRanges, type WeekDay } from './hours';

// KAN-165: several ranges per day (site panel; contract note 50), overlap check, crossing midnight.
const BASE = 'http://panel.test/v1';
const api = () => createPanelApi(BASE, { retries: 0 });
const day = (ranges: { from: string; to: string }[]): WeekDay => withRanges({ day: 0, on: true }, ranges);

beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  useHours.getState().reset();
});

describe('ranges of a day', () => {
  it('one range keeps the contract shape (from/to, no ranges field)', () => {
    expect(day([{ from: '11:00', to: '23:00' }])).toEqual({ day: 0, on: true, from: '11:00', to: '23:00' });
    expect(dayRanges({ day: 0, on: true, from: '11:00', to: '23:00' })).toEqual([
      { from: '11:00', to: '23:00' },
    ]);
  });

  it('two ranges: from/to mirror the first, ranges holds all of them', () => {
    const d = day([
      { from: '11:00', to: '15:00' },
      { from: '18:00', to: '02:00' },
    ]);
    expect(d).toMatchObject({ from: '11:00', to: '15:00' });
    expect(dayRanges(d)).toHaveLength(2);
  });

  it('22:00–02:00 is valid (crosses midnight)', () => {
    expect(dayError(day([{ from: '22:00', to: '02:00' }]))).toBeUndefined();
    expect(
      dayError(
        day([
          { from: '11:00', to: '15:00' },
          { from: '22:00', to: '02:00' },
        ]),
      ),
    ).toBeUndefined();
  });

  it('overlapping or touching-inside ranges are a Persian error', () => {
    expect(
      dayError(
        day([
          { from: '11:00', to: '15:00' },
          { from: '14:00', to: '18:00' },
        ]),
      ),
    ).toBe('بازه‌های این روز هم‌پوشانی دارند');
    expect(
      dayError(
        day([
          { from: '18:00', to: '01:00' },
          { from: '11:00', to: '23:00' },
        ]),
      ),
    ).toBe('بازه‌های این روز هم‌پوشانی دارند');
    // Back to back is fine.
    expect(
      dayError(
        day([
          { from: '11:00', to: '15:00' },
          { from: '15:00', to: '18:00' },
        ]),
      ),
    ).toBeUndefined();
  });

  it('every range needs end after start', () => {
    expect(
      dayError(
        day([
          { from: '11:00', to: '15:00' },
          { from: '19:00', to: '19:00' },
        ]),
      ),
    ).toBe('ساعت پایان باید بعد از ساعت شروع باشد');
  });

  it('normalizeWeek keeps the extra ranges', () => {
    const w = normalizeWeek([
      day([
        { from: '11:00', to: '15:00' },
        { from: '18:00', to: '23:00' },
      ]),
    ]);
    expect(dayRanges(w[0])).toHaveLength(2);
  });
});

describe('nextRange', () => {
  it('opens when the last range closes, one hour long; after midnight it starts at 05:00', () => {
    expect(nextRange({ from: '11:00', to: '15:00' })).toEqual({ from: '15:00', to: '16:00' });
    expect(nextRange({ from: '18:00', to: '01:00' })).toEqual({ from: '05:00', to: '06:00' });
  });
});

describe('saving ranges', () => {
  it('sends all ranges of a day', async () => {
    await useHours.getState().load(api());
    const next = useHours.getState().days!.map((d) =>
      d.day === 0
        ? day([
            { from: '11:00', to: '15:00' },
            { from: '18:00', to: '02:00' },
          ])
        : d,
    );
    expect(await useHours.getState().save(next, api())).toBeNull();
    expect((db.hours[0] as WeekDay).ranges).toHaveLength(2);
  });

  it('a 422 from the server returns its Persian message', async () => {
    await useHours.getState().load(api());
    server.use(
      http.put(`${BASE}/r/hours`, () =>
        HttpResponse.json({ code: 'VALIDATION', message: 'بازه‌های شنبه هم‌پوشانی دارند' }, { status: 422 }),
      ),
    );
    expect(await useHours.getState().save(useHours.getState().days!, api())).toBe(
      'بازه‌های شنبه هم‌پوشانی دارند',
    );
  });
});
