import { vi } from 'vitest';

/** jsdom has no matchMedia: stub it with the given query results (everything else is false). */
export function fakeMedia(results: Record<string, boolean>): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: results[query] === true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
