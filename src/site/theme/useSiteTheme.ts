import { useLayoutEffect } from 'react';

/**
 * The public site has no dark theme (KAN-129): always light. The apps' saved choice (`dk-theme`) is never
 * read; a `data-theme` left on <html> is removed, so the shared dark token block cannot apply.
 */
export function useSiteTheme(): 'light' {
  useLayoutEffect(() => {
    document.documentElement.removeAttribute('data-theme');
  }, []);
  return 'light';
}
