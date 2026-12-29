import { ROUTES } from '../router/router';
import { NAV, navFor, navTitle, type NavGroup } from './nav';

const FIXTURE: NavGroup[] = [
  { title: 'الف', items: [{ key: 'a', label: 'یک', icon: 'dash', route: 'home' }] },
  {
    title: 'ب',
    items: [
      { key: 'b', label: 'دو', icon: 'log', superOnly: true, route: 'forbidden' },
      { key: 'c', label: 'سه', icon: 'log' },
    ],
  },
  { title: 'پ', items: [{ key: 'd', label: 'چهار', icon: 'log' }] },
];

describe('admin nav config', () => {
  it('a super admin sees every built item, grouped', () => {
    expect(navFor('super', FIXTURE).map((g) => [g.title, g.items.map((i) => i.key)])).toEqual([
      ['الف', ['a']],
      ['ب', ['b']],
    ]);
  });

  it('a city admin never sees a super-only item; empty groups are dropped', () => {
    const shown = navFor('city', FIXTURE).map((g) => [g.title, g.items.map((i) => i.key)]);
    expect(shown).toEqual([['الف', ['a']]]);
  });

  it('the real menu starts with the dashboard for both roles', () => {
    for (const role of ['super', 'city'] as const) {
      expect(navFor(role)[0].items[0]).toMatchObject({ key: 'dash', route: 'home', label: 'داشبورد' });
    }
  });

  it('the real menu hides every super-only item from a city admin', () => {
    const superOnly = NAV.flatMap((g) => g.items.filter((i) => i.superOnly).map((i) => i.key));
    const expected = [
      'shebaq',
      'fees',
      'gateways',
      'providers',
      'cities',
      'admins',
      'settings',
      'content',
      'log',
    ];
    expect(superOnly).toEqual(expected);
    const cityKeys = navFor('city').flatMap((g) => g.items.map((i) => i.key));
    expect(cityKeys.filter((k) => superOnly.includes(k))).toEqual([]);
  });

  it('item role and route role agree (the server enforces the route)', () => {
    for (const item of NAV.flatMap((g) => g.items)) {
      if (!item.route) continue;
      const roles = ROUTES[item.route].roles;
      expect(roles, item.key).not.toBeNull();
      expect(roles!.includes('city'), item.key).toBe(!item.superOnly);
      expect(roles!.includes('super'), item.key).toBe(true);
    }
  });

  it('every key is unique', () => {
    const keys = NAV.flatMap((g) => g.items.map((i) => i.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives the header crumb of a route', () => {
    expect(navTitle('home')).toEqual({ group: 'نمای کلی', label: 'داشبورد' });
    expect(navTitle('login')).toBeNull();
  });
});
