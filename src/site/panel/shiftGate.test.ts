import { describe, expect, it } from 'vitest';
import { needsShift, rememberShiftTarget, takeShiftTarget } from './shiftGate';

// KAN-160: orders only arrive (with sound) after the «شروع شیفت» tap of this page load.
describe('needsShift', () => {
  it('sends the live pages to the shift screen until the shift has started', () => {
    expect(needsShift('panel', false)).toBe(true);
    expect(needsShift('panelOrder', false)).toBe(true);
  });
  it('lets everything through once it has started', () => {
    expect(needsShift('panel', true)).toBe(false);
    expect(needsShift('panelOrder', true)).toBe(false);
  });
  it('never blocks the shift page itself or the pages that need no live orders', () => {
    for (const n of [
      'panelShift',
      'panelMenu',
      'panelFood',
      'panelHours',
      'panelSettings',
      'panelAccount',
      'panelReports',
      'panelSettlements',
      'panelSettlement',
    ] as const)
      expect(needsShift(n, false)).toBe(false);
  });
});

describe('the page asked for before the shift started (deep links)', () => {
  it('is remembered once and handed back after the shift starts', () => {
    expect(takeShiftTarget()).toBeNull();
    rememberShiftTarget('/panel/orders/o7');
    expect(takeShiftTarget()).toBe('/panel/orders/o7');
    expect(takeShiftTarget()).toBeNull();
  });

  it('keeps only live panel pages, never another site or the shift page itself', () => {
    for (const bad of [
      'https://evil.example/panel',
      '//evil.example',
      '/orders/o1',
      '/panel/shift',
      '/panel/menu',
    ])
      rememberShiftTarget(bad);
    expect(takeShiftTarget()).toBeNull();
  });
});
