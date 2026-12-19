import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Perf guard (login Lighthouse ≥ 90): the registry — and so the login route — must not import the post-login
 * screens statically; they are `import()` chunks. A static import silently puts them back in the entry bundle.
 */
const src = readFileSync(resolve(__dirname, 'registry.tsx'), 'utf8');
const EAGER = new Set(['./auth/LoginScreen', './auth/ShiftScreen', './StackScreens']);

describe('panel screen registry code splitting', () => {
  it('only the login, shift (first screen after sign-in, tiny) and error screens are static imports', () => {
    const statics = [...src.matchAll(/^import [^;]*? from '(\.[^']+)';/gms)].map((m) => m[1]);
    const screens = statics.filter((p) =>
      /\/(screens|auth|orders|menu|reports|account|reg)\b|^\.\/[A-Z]/.test(p),
    );
    for (const p of screens) {
      if (p === '../lazy' || p === '../nav/nav' || p === '../shell/hosts') continue;
      expect(EAGER.has(p), `${p} must be lazy`).toBe(true);
    }
  });

  it('orders, menu, reports, settle, account and support screens are dynamic imports', () => {
    for (const m of [
      'orders/OrdersScreen',
      'menu/MenuScreen',
      'reports/ReportsScreen',
      'reports/SettleScreen',
      'account/AccountScreen',
      'account/SupportScreens',
    ])
      expect(src).toContain(`import('./${m}')`);
  });
});
