/**
 * Design sample data of the site prototype (demo owner account, the yellow «ورود نمونه» box, fake contacts,
 * fake home stats, the eNamad placeholder) exists only in the dev server and mock builds (KAN-128).
 * The production build never contains it: `scripts/check-no-demo.mjs` fails CI if it does.
 */
import type { SiteDemoData } from './demoData';

export type { SiteDemoData };

interface BuildEnv {
  DEV: boolean;
  MODE: string;
}

/** True in the dev server (`dev:site`, `dev:site:mock`) and in `--mode mock` builds; false in production. */
export const isDemo = ({ DEV, MODE }: BuildEnv = import.meta.env) => DEV || MODE === 'mock';

/**
 * The sample data, or null outside demo builds. The condition is written out literally (not `isDemo()`):
 * Vite inlines DEV/MODE, Rollup folds the branch to `false` and drops the dynamic import, so the
 * demoData chunk is not even emitted in a production build.
 */
export async function loadSiteDemo(): Promise<SiteDemoData | null> {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'mock')) return null;
  return (await import('./demoData')).siteDemo;
}
