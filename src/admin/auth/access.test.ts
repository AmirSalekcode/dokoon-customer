import { ROUTES, type Role } from '../router/router';
import { access, cityQuery } from './access';
import type { AdminMe } from './session';

const me = (role: Role): AdminMe => ({
  id: role,
  name: role,
  email: `${role}@dokoon.app`,
  role,
  city: role === 'city' ? { id: 'shahreza', name: 'شهرضا', active: true } : null,
});
const SUPER_ONLY = ['super'] as const;

describe('route guard (role × route)', () => {
  it.each([
    [ROUTES.login.roles, null, 'ok'],
    [ROUTES.login.roles, 'super', 'ok'],
    [ROUTES.home.roles, null, 'login'],
    [ROUTES.home.roles, 'super', 'ok'],
    [ROUTES.home.roles, 'city', 'ok'],
    [ROUTES.forbidden.roles, 'city', 'ok'],
    [SUPER_ONLY, null, 'login'],
    [SUPER_ONLY, 'super', 'ok'],
    [SUPER_ONLY, 'city', 'forbidden'],
  ] as const)('%j as %s → %s', (roles, role, out) => {
    expect(access(roles, role ? me(role) : null)).toBe(out);
  });
});

describe('city scoping of requests', () => {
  it('a super admin sends the picked city, or none for «همه‌ی شهرها»', () => {
    expect(cityQuery(me('super'), 'nain')).toEqual({ cityId: 'nain' });
    expect(cityQuery(me('super'), null)).toEqual({});
  });
  it('a city admin never sends a cityId (the server uses their own city)', () => {
    expect(cityQuery(me('city'), 'nain')).toEqual({});
    expect(cityQuery(me('city'), null)).toEqual({});
    expect(cityQuery(null, 'nain')).toEqual({});
  });
});
