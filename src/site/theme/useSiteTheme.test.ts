import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSiteTheme } from './useSiteTheme';

// KAN-129: the site is light only, whatever the apps saved or the device prefers.
describe('useSiteTheme', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  it('is light even with a saved dark choice, without reading it', () => {
    localStorage.setItem('dk-theme', 'dark');
    const read = vi.spyOn(Storage.prototype, 'getItem');
    document.documentElement.setAttribute('data-theme', 'dark');

    const { result } = renderHook(() => useSiteTheme());

    expect(result.current).toBe('light');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(read).not.toHaveBeenCalled();
  });
});
