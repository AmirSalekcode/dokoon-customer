import { useCallback, useEffect, useRef, useState } from 'react';
import { goUrl } from '../router/router';

const ENTRY = 'dkAdminDrawer';
const FOCUSABLE = 'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const onDrawerEntry = () => Boolean((history.state as Record<string, unknown> | null)?.[ENTRY]);

/**
 * The phone/tablet menu drawer (<1024, KAN-211). Opening it adds one history entry so «back» (browser or
 * Android) closes it; Escape and the scrim close it too. While open, focus stays inside it and returns to
 * the opener afterwards. A menu link replaces the drawer's entry, so «back» then goes to the page before.
 */
export function useDrawer() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const openDrawer = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    history.pushState({ [ENTRY]: true }, '', location.pathname + location.search);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    if (onDrawerEntry()) history.back();
  }, []);

  const navigate = useCallback((url: string) => {
    setOpen(false);
    if (!onDrawerEntry()) goUrl(url);
    else if (url === location.pathname + location.search) history.back();
    else goUrl(url, 'replace');
  }, []);

  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    el?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    const onPop = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab' && el) {
        const items = el.querySelectorAll<HTMLElement>(FOCUSABLE);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    // The drawer only exists below 1024: widening the window closes it.
    const wide = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const onWide = (e: MediaQueryListEvent) => {
      if (e.matches) close();
    };
    window.addEventListener('popstate', onPop);
    el?.addEventListener('keydown', onKey);
    wide?.addEventListener('change', onWide);
    return () => {
      window.removeEventListener('popstate', onPop);
      el?.removeEventListener('keydown', onKey);
      wide?.removeEventListener('change', onWide);
      opener.current?.focus({ preventScroll: true });
    };
  }, [open, close]);

  return { open, ref, openDrawer, close, navigate };
}
