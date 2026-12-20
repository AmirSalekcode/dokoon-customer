import { bannerStatus, parseBanner, type BannerForm } from './banner';

const TODAY = '2026-12-20';
const ok: BannerForm = {
  title: 'تخفیف شب یلدا',
  kind: 'MAIN',
  cityId: 'shahreza',
  startDay: '2026-12-20',
  endDay: '2026-12-30',
  destination: { kind: 'offers' },
  hasImage: true,
};

describe('banner form', () => {
  it('accepts a complete form', () => {
    expect(parseBanner(ok, 'create', TODAY)).toEqual({ ok: true });
  });
  it.each([
    ['title too short', { title: 'ا' }, 'title'],
    ['title too long', { title: 'ا'.repeat(61) }, 'title'],
    ['no city', { cityId: '' }, 'cityId'],
    ['no image', { hasImage: false }, 'image'],
    ['no start', { startDay: '' }, 'startDay'],
    ['no end', { endDay: '' }, 'endDay'],
    ['end before start', { endDay: '2026-12-19' }, 'endDay'],
    ['restaurant without id', { destination: { kind: 'rest' as const } }, 'destination'],
    ['category without id', { destination: { kind: 'cat' as const } }, 'destination'],
  ])('refuses: %s', (_n, patch, key) => {
    const r = parseBanner({ ...ok, ...patch }, 'create', TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toContain(key);
  });
  it('the start day may not be in the past on create, but an edit keeps its old start', () => {
    const old = { ...ok, startDay: '2026-12-10' };
    expect(parseBanner(old, 'create', TODAY)).toMatchObject({ ok: false });
    expect(parseBanner(old, 'edit', TODAY)).toEqual({ ok: true });
  });
  it('a one-day banner (end = start) is fine', () => {
    expect(parseBanner({ ...ok, endDay: ok.startDay }, 'create', TODAY)).toEqual({ ok: true });
  });
});

describe('banner status from the dates', () => {
  const b = (startDay: string, endDay: string, enabled = true) => ({ startDay, endDay, enabled });
  it('active between the days, including the last day', () => {
    expect(bannerStatus(b('2026-12-01', '2026-12-30'), TODAY)).toBe('active');
    expect(bannerStatus(b('2026-12-01', TODAY), TODAY)).toBe('active');
    expect(bannerStatus(b(TODAY, TODAY), TODAY)).toBe('active');
  });
  it('scheduled before the start, ended after the end', () => {
    expect(bannerStatus(b('2026-12-21', '2026-12-30'), TODAY)).toBe('scheduled');
    expect(bannerStatus(b('2026-12-01', '2026-12-19'), TODAY)).toBe('ended');
  });
  it('off wins over active/scheduled, but an ended banner stays «ended»', () => {
    expect(bannerStatus(b('2026-12-01', '2026-12-30', false), TODAY)).toBe('off');
    expect(bannerStatus(b('2026-12-21', '2026-12-30', false), TODAY)).toBe('off');
    expect(bannerStatus(b('2026-12-01', '2026-12-19', false), TODAY)).toBe('ended');
  });
});
