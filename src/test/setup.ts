import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { cleanup } from '@testing-library/react';
import { resetMockDb } from '@/mocks/handlers';
import { server } from '@/mocks/node';
import { settleSplitComponents } from '@/panel/lazy';

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  // Panel screens are code-split chunks; tests render them synchronously, so load every one a test file imported.
  await settleSplitComponents();
});
afterEach(() => {
  server.resetHandlers();
  resetMockDb();
  cleanup();
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
});
afterAll(() => server.close());
