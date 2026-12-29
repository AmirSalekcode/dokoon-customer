import { afterEach, expect, it, vi } from 'vitest';
import { crashKind } from './crash';

afterEach(() => vi.restoreAllMocks());

it('a page whose code did not load is a connection problem, any other crash is ours', () => {
  expect(crashKind(new TypeError('Failed to fetch dynamically imported module: http://x/a.js'))).toBe(
    'offline',
  );
  expect(crashKind(new TypeError('error loading dynamically imported module'))).toBe('offline');
  expect(crashKind(new TypeError('Importing a module script failed.'))).toBe('offline');
  expect(crashKind(new Error('Unable to preload CSS for /a.css'))).toBe('offline');
  expect(crashKind(new Error('x is undefined'))).toBe('e500');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  expect(crashKind(new Error('x is undefined'))).toBe('offline');
});
