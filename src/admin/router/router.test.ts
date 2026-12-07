import { goUrl, matchPath, pathOf, safeAfter, useAdminRouter } from './router';

describe('admin router', () => {
  it('matches known paths, with or without a trailing slash', () => {
    expect(matchPath('/')).toBe('home');
    expect(matchPath('/login')).toBe('login');
    expect(matchPath('/login/')).toBe('login');
    expect(matchPath('/nope')).toBeNull();
  });

  it('builds a path with a query', () => {
    expect(pathOf('login', { after: '/403' })).toBe('/login?after=%2F403');
    expect(pathOf('home')).toBe('/');
  });

  it.each([
    ['/403', '/403'],
    [null, '/'],
    ['https://evil.example/', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['/login?after=/', '/'],
    ['/unknown', '/'],
  ])('after=%s → %s', (after, out) => expect(safeAfter(after)).toBe(out));

  it('pushes and replaces history entries', () => {
    goUrl('/login?after=%2F');
    expect(useAdminRouter.getState().route).toBe('login');
    expect(useAdminRouter.getState().query.get('after')).toBe('/');
    goUrl('/', 'replace');
    expect(useAdminRouter.getState().route).toBe('home');
  });
});
