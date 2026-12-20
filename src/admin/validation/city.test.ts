import { describe, expect, it } from 'vitest';
import {
  emptyHours,
  HOURS_ACTIVE_MSG,
  LAT_MSG,
  LNG_MSG,
  NAME_MSG,
  OVERLAP_MSG,
  parseCity,
  RADIUS_MSG,
  TIME_MSG,
  type CityForm,
} from './city';

const base = (): CityForm => ({
  name: 'نائین',
  lat: '32.86',
  lng: '53.08',
  radius: '12',
  hours: emptyHours(),
  supportPhone: '',
});
const errorsOf = (f: CityForm, o?: { needHours?: boolean }) => {
  const r = parseCity(f, o);
  return r.ok ? {} : r.errors;
};

describe('city form validation (KAN-235)', () => {
  it('accepts a minimal city and normalizes Persian digits', () => {
    const f = { ...base(), lat: '۳۲٫۸۶', lng: '۵۳.۰۸', radius: '۱۲' };
    const r = parseCity(f);
    expect(r.ok && r.data).toMatchObject({
      center: { lat: 32.86, lng: 53.08 },
      radiusKm: 12,
      supportPhone: null,
    });
  });
  it('name needs 2..40 characters', () => {
    expect(errorsOf({ ...base(), name: 'ا' }).name).toBe(NAME_MSG);
    expect(errorsOf({ ...base(), name: 'ن'.repeat(41) }).name).toBe(NAME_MSG);
    expect(errorsOf({ ...base(), name: 'نا' }).name).toBeUndefined();
  });
  it.each([
    ['24.4', LAT_MSG],
    ['40.6', LAT_MSG],
    ['abc', LAT_MSG],
    ['', LAT_MSG],
  ])('latitude %s is rejected', (lat, msg) => expect(errorsOf({ ...base(), lat }).lat).toBe(msg));
  it.each(['24.5', '40.5'])('latitude edge %s is accepted', (lat) =>
    expect(errorsOf({ ...base(), lat }).lat).toBeUndefined(),
  );
  it.each(['43.4', '63.6', 'x'])('longitude %s is rejected', (lng) =>
    expect(errorsOf({ ...base(), lng }).lng).toBe(LNG_MSG),
  );
  it.each(['0', '0.9', '100.1', '-3', ''])('radius %s is rejected', (radius) =>
    expect(errorsOf({ ...base(), radius }).radius).toBe(RADIUS_MSG),
  );
  it.each(['1', '100'])('radius edge %s is accepted', (radius) =>
    expect(errorsOf({ ...base(), radius }).radius).toBeUndefined(),
  );

  it('hours: a bad time, an end before the start and a half-filled range are errors', () => {
    const f = base();
    f.hours[0][0] = { from: '25:00', to: '12:00' };
    f.hours[1][0] = { from: '12:00', to: '09:00' };
    f.hours[2][0] = { from: '09:00', to: '' };
    const e = errorsOf(f);
    expect(e['hours0-0']).toBe(TIME_MSG);
    expect(e['hours1-0']).toBe(TIME_MSG);
    expect(e['hours2-0']).toBe(TIME_MSG);
  });
  it('hours: two ranges of one day must not overlap (touching is fine, order is free)', () => {
    const f = base();
    f.hours[0] = [
      { from: '09:00', to: '13:00' },
      { from: '12:30', to: '20:00' },
    ];
    expect(errorsOf(f).hours0).toBe(OVERLAP_MSG);
    f.hours[0] = [
      { from: '17:00', to: '22:00' },
      { from: '09:00', to: '13:00' },
    ];
    expect(errorsOf(f).hours0).toBeUndefined();
    f.hours[0] = [
      { from: '09:00', to: '13:00' },
      { from: '13:00', to: '20:00' },
    ];
    expect(errorsOf(f).hours0).toBeUndefined();
  });
  it('hours: sorted payload, closed days omitted; activation needs a working day', () => {
    const f = base();
    f.hours[3] = [
      { from: '۱۷:۰۰', to: '۲۲:۰۰' },
      { from: '09:00', to: '13:00' },
    ];
    const r = parseCity(f, { needHours: true });
    expect(r.ok && r.data.hours.days).toEqual([
      {
        day: 3,
        ranges: [
          { from: '09:00', to: '13:00' },
          { from: '17:00', to: '22:00' },
        ],
      },
    ]);
    expect(errorsOf(base(), { needHours: true }).hours).toBe(HOURS_ACTIVE_MSG);
    expect(errorsOf(base()).hours).toBeUndefined();
  });
  it('support phone is optional digits only', () => {
    expect(errorsOf({ ...base(), supportPhone: '031-1234 5678' }).supportPhone).toBeUndefined();
    expect(errorsOf({ ...base(), supportPhone: '+98 31' }).supportPhone).toBeDefined();
  });
});
