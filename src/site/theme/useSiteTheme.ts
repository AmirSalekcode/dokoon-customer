import { useTheme, type Theme } from '@/theme/theme';

/**
 * Light/dark theme of the public site (D-188, overrides the KAN-129 "light only" rule): the apps' shared
 * store, so the choice is the same `dk-theme` key and "system" follows the device (D-60).
 */
export function useSiteTheme(): { theme: Theme; toggle: () => void } {
  const theme = useTheme((st) => st.theme);
  const setMode = useTheme((st) => st.setMode);
  return { theme, toggle: () => setMode(theme === 'dark' ? 'light' : 'dark') };
}
