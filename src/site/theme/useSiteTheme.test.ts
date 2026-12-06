import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { THEME_KEY, useTheme } from '@/theme/theme';
import { useSiteTheme } from './useSiteTheme';

// KAN-182 (D-188, overrides KAN-129): the site has the apps' light/dark switch, stored in `dk-theme`.
describe('useSiteTheme', () => {
  afterEach(() => {
    act(() => useTheme.getState().setMode('system'));
    localStorage.clear();
  });

  it('is light by default', () => {
    const { result } = renderHook(() => useSiteTheme());
    expect(result.current.theme).toBe('light');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
  });

  it('switches to dark and back, remembering the choice', () => {
    const { result } = renderHook(() => useSiteTheme());
    act(() => result.current.toggle());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    act(() => result.current.toggle());
    expect(result.current.theme).toBe('light');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
});
