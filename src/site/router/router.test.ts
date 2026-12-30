import { beforeEach, describe, expect, it, vi } from 'vitest';
import { back, go, initRouter, replace, setAccessCheck, useRouter } from './router';

// KAN-134: History-API router; back returns to the exact previous URL.
const here = () => window.location.pathname + window.location.search;
const popped = () =>
  new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }));

let stop: (() => void) | undefined;
function start(url: string) {
  window.history.replaceState(null, '', url);
  stop?.();
  stop = initRouter();
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  start('/');
});

describe('router', () => {
  it('reads the current URL on start', () => {
    start('/r/7?food=2');
    expect(useRouter.getState().match).toMatchObject({ name: 'restaurant', params: { id: '7' } });
  });

  it('unknown URL has no match (404)', () => {
    start('/nope');
    expect(useRouter.getState().match).toBeNull();
  });

  it('back after A→B→C returns to B, then A', async () => {
    go('restaurants', {}, { cat: '1' });
    go('restaurant', { id: '7' });
    let p = popped();
    back();
    await p;
    expect(here()).toBe('/restaurants?cat=1');
    expect(useRouter.getState().match?.name).toBe('restaurants');
    p = popped();
    back();
    await p;
    expect(here()).toBe('/');
  });

  it('a deep link goes back to the logical parent', () => {
    start('/orders/9');
    back();
    expect(here()).toBe('/orders');
    back();
    expect(here()).toBe('/');
    back();
    expect(here()).toBe('/');
  });

  it('keeps the history position across a reload', async () => {
    go('cart');
    stop?.();
    stop = initRouter();
    const p = popped();
    back();
    await p;
    expect(here()).toBe('/');
  });

  it('replace does not add a history entry', () => {
    start('/restaurants');
    const before = window.history.length;
    replace('restaurants', {}, { sort: 'rating' });
    expect(window.history.length).toBe(before);
    expect(here()).toBe('/restaurants?sort=rating');
  });

  it('replacing with another page starts at the top; a filter on the same page keeps the place', () => {
    go('restaurants');
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 420 });
    replace('restaurants', {}, { sort: 'rating' });
    expect(useRouter.getState().scrollY).toBe(420);
    replace('offers');
    expect(useRouter.getState().scrollY).toBe(0);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  it('a new page starts at the top; back restores the scroll position', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 420 });
    go('restaurants');
    expect(useRouter.getState().scrollY).toBe(0);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    const p = popped();
    back();
    await p;
    expect(useRouter.getState().scrollY).toBe(420);
  });

  it('going to the same URL twice does not stack it', () => {
    go('cart');
    const before = window.history.length;
    go('cart');
    expect(window.history.length).toBe(before);
  });
});

describe('access guard', () => {
  it('sends a guest to /login?after=<page> without keeping the protected entry', () => {
    setAccessCheck((auth) => auth === 'public');
    go('checkout');
    expect(here()).toBe('/login?after=%2Fcheckout');
    expect(useRouter.getState().match?.name).toBe('login');
  });

  it('guards a deep link too', () => {
    setAccessCheck((auth) => auth === 'public');
    start('/panel/menu');
    expect(here()).toBe('/login?after=%2Fpanel%2Fmenu');
  });

  it('waits while the session is still unknown, then applies the check', () => {
    setAccessCheck(() => 'unknown');
    start('/orders');
    expect(here()).toBe('/orders');
    setAccessCheck((auth) => auth === 'public');
    expect(here()).toBe('/login?after=%2Forders');
  });
});
