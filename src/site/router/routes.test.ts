import { describe, expect, it } from 'vitest';
import { buildPath, matchUrl, parentUrl, ROUTES, safeAfter, type RouteName } from './routes';

// KAN-134: URL table (ROADMAP-SITE.md §3), back rule and `after` validation.
const table: [RouteName, Record<string, string>, string][] = [
  ['home', {}, '/'],
  ['restaurants', {}, '/restaurants'],
  ['search', {}, '/search'],
  ['restaurant', { id: '7' }, '/r/7'],
  ['restinfo', { id: '7' }, '/r/7/info'],
  ['offers', {}, '/offers'],
  ['campaign', { id: '3' }, '/campaign/3'],
  ['cart', {}, '/cart'],
  ['checkout', {}, '/checkout'],
  ['gateway', {}, '/pay/gateway'],
  ['payreturn', {}, '/pay/return'],
  ['orders', {}, '/orders'],
  ['track', { id: '9' }, '/orders/9'],
  ['paid', { id: '9' }, '/orders/9/paid'],
  ['payfail', { id: '9' }, '/orders/9/payfail'],
  ['cancel', { id: '9' }, '/orders/9/cancel'],
  ['report', { id: '9' }, '/orders/9/report'],
  ['rateorder', { id: '9' }, '/orders/9/rate'],
  ['addresses', {}, '/addresses'],
  ['addaddr', {}, '/addresses/new'],
  ['promos', {}, '/promos'],
  ['notifs', {}, '/notifications'],
  ['account', {}, '/account'],
  ['editprof', {}, '/account/edit'],
  ['settings', {}, '/account/settings'],
  ['favs', {}, '/account/favorites'],
  ['invite', {}, '/account/invite'],
  ['rateapp', {}, '/account/rate-app'],
  ['login', {}, '/login'],
  ['otp', {}, '/login/otp'],
  ['setup', {}, '/setup'],
  ['rolemis', {}, '/setup/role-mismatch'],
  ['noowner', {}, '/setup/no-owner'],
  ['apply', {}, '/apply'],
  ['support', {}, '/support'],
  ['newticket', {}, '/support/new'],
  ['ticket', { id: 't1' }, '/support/tickets/t1'],
  ['about', {}, '/about'],
  ['terms', {}, '/terms'],
  ['privacy', {}, '/privacy'],
  ['partnerTerms', {}, '/partner-terms'],
  ['cookies', {}, '/cookies'],
  ['social', {}, '/socials'],
  ['install', {}, '/install'],
  ['faq', {}, '/faq'],
  ['panel', {}, '/panel'],
  ['panelShift', {}, '/panel/shift'],
  ['panelOrder', { id: '4' }, '/panel/orders/4'],
  ['panelMenu', {}, '/panel/menu'],
  ['panelFood', { foodId: '5' }, '/panel/menu/5'],
  ['panelHours', {}, '/panel/hours'],
  ['panelSettings', {}, '/panel/settings'],
  ['panelAccount', {}, '/panel/account'],
  ['panelReports', {}, '/panel/reports'],
  ['panelSettlements', {}, '/panel/settlements'],
  ['panelSettlement', { id: '2' }, '/panel/settlements/2'],
];

describe('URL table', () => {
  it('covers every route name', () => {
    expect(table.map(([n]) => n).sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it.each(table)('%s round-trips name ↔ path', (name, params, path) => {
    expect(buildPath(name, params)).toBe(path);
    expect(matchUrl(path)).toMatchObject({ name, params });
  });

  it('keeps the query (filters and overlay state live in the URL)', () => {
    expect(buildPath('restaurants', {}, { cat: 'kebab', open: '1', q: '' })).toBe(
      '/restaurants?cat=kebab&open=1',
    );
    expect(matchUrl('/r/7?food=12')).toMatchObject({ name: 'restaurant', query: { food: '12' } });
  });

  it('encodes parameters and ignores a trailing slash', () => {
    expect(buildPath('restaurant', { id: 'a/b' })).toBe('/r/a%2Fb');
    expect(matchUrl('/r/a%2Fb/')).toMatchObject({ name: 'restaurant', params: { id: 'a/b' } });
  });

  it.each(['/no-such-page', '/r', '/orders/9/nope', '/restaurants/x', '/r/%E0%A4%A'])(
    '%s is unknown (404)',
    (url) => {
      expect(matchUrl(url)).toBeNull();
    },
  );

  it('marks the protected areas', () => {
    expect(ROUTES.checkout.auth).toBe('customer');
    expect(ROUTES.track.auth).toBe('customer');
    expect(ROUTES.panel.auth).toBe('owner');
    expect(ROUTES.panelSettlement.auth).toBe('owner');
    expect(ROUTES.cart.auth).toBe('public');
    expect(ROUTES.login.auth).toBe('public');
  });
});

describe('logical parent (direct entry)', () => {
  it.each([
    ['/orders/9', '/orders'],
    ['/orders', '/'],
    ['/orders/9/rate', '/orders/9'],
    ['/r/7', '/restaurants'],
    ['/r/7/info', '/r/7'],
    ['/panel/orders/4', '/panel'],
    ['/panel/menu/5', '/panel/menu'],
    ['/panel/menu', '/panel'],
    ['/panel/settlements/2', '/panel/settlements'],
    ['/panel', '/'],
    ['/checkout', '/cart'],
    ['/no-such-page', '/'],
  ])('%s → %s', (url, parent) => {
    expect(parentUrl(url)).toBe(parent);
  });

  it('home has no parent', () => {
    expect(parentUrl('/')).toBeNull();
  });
});

describe('safeAfter (no open redirect)', () => {
  it.each(['/checkout', '/orders/9', '/restaurants?cat=1', '/panel/menu'])('accepts %s', (v) => {
    expect(safeAfter(v)).toBe(v);
  });

  it.each([
    'https://evil.com',
    '//evil.com',
    '/\\evil.com',
    '/..//evil.com',
    'javascript:alert(1)',
    'checkout',
    '/\t/evil.com',
    '/no-such-page',
    '/login?after=%2Fcheckout',
    '',
    null,
    undefined,
  ])('rejects %s', (v) => {
    expect(safeAfter(v)).toBeNull();
  });
});
