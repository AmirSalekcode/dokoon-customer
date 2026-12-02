import { describe, expect, it } from 'vitest';
import { ROUTES } from '../router/routes';
import {
  PANEL_MENU,
  PANEL_ROUTE_NAMES,
  isPanelRoute,
  sectionOf,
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
});
