import { describe, expect, it } from 'vitest';
import { ROUTES } from '../router/routes';
import {
  PANEL_MENU,
  panelLead,
  PANEL_ROUTE_NAMES,
  isPanelRoute,
  panelTitle,
  sectionOf,
  stackForRoute,
  targetForRoute,
  urlForScreen,
} from './panelUrls';

describe('panel URL table (KAN-159)', () => {
  it('lists exactly the owner routes of the site router', () => {
    const owner = Object.keys(ROUTES).filter((n) => n.startsWith('panel'));
    expect([...PANEL_ROUTE_NAMES].sort()).toEqual(owner.sort());
    expect(isPanelRoute('home')).toBe(false);
  });

  it('maps routes to panel screens', () => {
    expect(targetForRoute('panel', {})).toEqual({ screen: 'orders', params: {} });
    expect(targetForRoute('panelOrder', { id: 'o1' })).toEqual({ screen: 'order', params: { id: 'o1' } });
    expect(targetForRoute('panelFood', { foodId: 'f9' })).toEqual({ screen: 'dish', params: { id: 'f9' } });
    expect(targetForRoute('panelFood', { foodId: 'new' }, { cat: 'c2' })).toEqual({
      screen: 'dish',
      params: { cat: 'c2' },
    });
    expect(targetForRoute('panelSettlement', { id: 's1' }).screen).toBe('settle');
  });

  it('maps panel screens back to URLs, round trip', () => {
    expect(urlForScreen('orders')).toBe('/panel');
    expect(urlForScreen('order', { id: 'o1' })).toBe('/panel/orders/o1');
    expect(urlForScreen('dish', { id: 'f9' })).toBe('/panel/menu/f9');
    expect(urlForScreen('dish', { cat: 'c2' })).toBe('/panel/menu/new?cat=c2');
    expect(urlForScreen('settle', { id: 's1' })).toBe('/panel/settlements/s1');
    // sub-screens stay on their parent's URL
    expect(urlForScreen('cats')).toBeNull();
    expect(urlForScreen('group')).toBeNull();
  });

  it('lights one header item per route and every item is reachable', () => {
    expect(sectionOf('panelOrder')).toBe('orders');
    expect(sectionOf('panelFood')).toBe('menu');
    expect(sectionOf('panelSettlement')).toBe('reports');
    expect(sectionOf('panelHours')).toBe('account');
    expect(new Set(PANEL_MENU.map((m) => m.section)).size).toBe(4);
  });

  it('a direct URL to a sub-page puts its logical parent under it, so back and save return there (KAN-164)', () => {
    const screens = (name: Parameters<typeof stackForRoute>[0], params = {}) =>
      stackForRoute(name, params).map((t) => t.screen);
    expect(screens('panelFood', { foodId: 'f9' })).toEqual(['menu', 'dish']);
    expect(screens('panelOrder', { id: 'o1' })).toEqual(['orders', 'order']);
    expect(screens('panelHours')).toEqual(['account', 'hours']);
    expect(screens('panelSettings')).toEqual(['account', 'info']);
    expect(screens('panelSettlement', { id: 's1' })).toEqual(['reports', 'settle']);
    expect(screens('panelMenu')).toEqual(['menu']);
    expect(screens('panelShift')).toEqual(['shift']);
    expect(stackForRoute('panelFood', { foodId: 'f9' })[1]).toEqual({ screen: 'dish', params: { id: 'f9' } });
  });
});

// KAN-178: every panel page has an h1 (axe page-has-heading-one; screen-reader page navigation).
describe('panelTitle', () => {
  it.each(PANEL_ROUTE_NAMES)('%s has a Persian title', (name) => {
    expect(panelTitle(name, { id: 'o1', foodId: 'm2' })).toMatch(/^[؀-ۿ‌ ]+$/);
  });
  it('names a new dish apart from an edited one', () => {
    expect(panelTitle('panelFood', { foodId: 'new' })).toBe('غذای جدید');
    expect(panelTitle('panelFood', { foodId: 'm2' })).toBe('ویرایش غذا');
  });
});

// KAN-196: only the four main sections carry a visible lead line under their title.
describe('panelLead', () => {
  it('has a line for the main sections and none for sub-pages', () => {
    expect(panelLead('panel')).toMatch(/سفارش/);
    expect(panelLead('panelMenu')).toBeTruthy();
    expect(panelLead('panelReports')).toBeTruthy();
    expect(panelLead('panelAccount')).toBeTruthy();
    expect(panelLead('panelOrder')).toBeUndefined();
    expect(panelLead('panelFood')).toBeUndefined();
  });
});
