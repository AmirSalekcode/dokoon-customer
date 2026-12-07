import { create } from 'zustand';
import type { Role } from '../router/router';
import type { AdminMe } from './session';

/**
 * Roles and city scope (KAN-210). The SERVER enforces both (contract: `x-roles`, `x-city-scoped`, a city
 * admin's `cityId` is ignored); the panel only mirrors them so nobody lands on a page they cannot use.
 */
export type Access = 'ok' | 'login' | 'forbidden';

export function access(roles: readonly Role[] | null, me: AdminMe | null): Access {
  if (roles === null) return 'ok';
  if (!me) return 'login';
  return roles.includes(me.role) ? 'ok' : 'forbidden';
}

/** The super admin's city choice; null = «همه‌ی شهرها». Kept in memory only. */
export const useAdminCity = create<{ cityId: string | null }>(() => ({ cityId: null }));
export const pickCity = (cityId: string | null) => useAdminCity.setState({ cityId });

/** Query part of a city-scoped request: a city admin never sends one. */
export function cityQuery(me: AdminMe | null, cityId: string | null): { cityId?: string } {
  return me?.role === 'super' && cityId ? { cityId } : {};
}
