import { BRAND } from '@/brand';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCourierNav } from '../nav/nav';
import { openCourierLink, parseCourierLink } from './app';

// KAN-103: courier Android app links.
const screens = () => useCourierNav.getState().stack.map((r) => r.screen);

beforeEach(() => {
  useCourierNav.getState().resetTo('login');
});

describe('parseCourierLink', () => {
  it('reads the app scheme and the courier domain', () => {
    expect(parseCourierLink('ir.loghmechiapp.courier://orders')).toEqual({ screen: 'orders' });
    expect(parseCourierLink('ir.loghmechiapp.courier://earn')).toEqual({ screen: 'earn' });
    expect(parseCourierLink('ir.loghmechiapp.courier://hist')).toEqual({ screen: 'hist' });
    expect(parseCourierLink(`https://courier.${BRAND.domain}/docs`)).toEqual({ screen: 'docs' });
  });

  it('ignores foreign apps and hosts, unsafe screens and extra parts', () => {
    for (const url of [
      'https://evil.example/orders',
      `http://courier.${BRAND.domain}/orders`,
      'ir.loghmechiapp.customer://orders',
      'ir.loghmechiapp.restaurant://orders',
      'ir.loghmechiapp.courier://login',
      'ir.loghmechiapp.courier://reg',
      'ir.loghmechiapp.courier://order',
      'ir.loghmechiapp.courier://sheba',
      'ir.loghmechiapp.courier://error',
      'ir.loghmechiapp.courier://constructor',
      'ir.loghmechiapp.courier://orders/extra',
      'ir.loghmechiapp.courier://',
      'not a url',
    ])
      expect(parseCourierLink(url), url).toBeNull();
  });
});

describe('openCourierLink', () => {
  it('is ignored before the courier reaches the tabs', () => {
    for (const s of ['login', 'reg', 'wait', 'perm', 'boot'] as const) {
      useCourierNav.getState().resetTo(s);
      expect(openCourierLink({ screen: 'earn' }), s).toBe(false);
      expect(screens()).toEqual([s]);
    }
  });

  it('switches tabs', () => {
    useCourierNav.getState().resetTo('orders');
    expect(openCourierLink({ screen: 'account' })).toBe(true);
    expect(screens()).toEqual(['account']);
  });

  it('opens sub-pages on top of their own tab so back returns there', () => {
    useCourierNav.getState().resetTo('orders');
    openCourierLink({ screen: 'settle' });
    expect(screens()).toEqual(['earn', 'settle']);
    openCourierLink({ screen: 'support' });
    expect(screens()).toEqual(['account', 'support']);
    useCourierNav.getState().back();
    expect(screens()).toEqual(['account']);
  });

  it('never hides an open offer alert or a delivery in progress', () => {
    useCourierNav.getState().resetTo('orders');
    useCourierNav.getState().openOverlay({ kind: 'alr' } as never);
    expect(openCourierLink({ screen: 'earn' })).toBe(false);
    expect(useCourierNav.getState().overlay?.kind).toBe('alr');

    useCourierNav.getState().resetTo('orders');
    useCourierNav.getState().push('order', { id: 'o1' });
    expect(openCourierLink({ screen: 'account' })).toBe(false);
    expect(screens()).toEqual(['orders', 'order']);
  });
});
