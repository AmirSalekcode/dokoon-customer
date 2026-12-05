import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

// KAN-157: copying uses the Clipboard API and falls back to a hidden textarea + execCommand.
afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
});

describe('copyText', () => {
  it('uses the Clipboard API', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    expect(await copyText('ABC')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('ABC');
  });

  it('falls back when the Clipboard API is missing or refused', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => Promise.reject(new Error('denied')) },
      configurable: true,
    });
    const exec = vi.fn(() => true);
    document.execCommand = exec;
    expect(await copyText('ABC')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });
});
