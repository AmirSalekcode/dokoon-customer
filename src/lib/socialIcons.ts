import { ICONS } from '@/components/primitives/Icon';

/** Line icons per network host (from the prototype); unknown hosts get the share icon. */
const BRAND_ICONS: Record<string, string> = {
  'instagram.com':
    'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17.2 6.8h.01',
  't.me': 'M21 4L3 11l5 2 2 6 3-4 5 4zM8 13l9-6',
  'eitaa.com': 'M5 5h14v10H11l-4 4v-4H5zM9 9h6M9 12h4',
  'wa.me': 'M4 20l1.4-4.2A8 8 0 1 1 8.2 18.6zM9 9c0 3 3 6 6 6l1-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2z',
  'aparat.com': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM10 8.5v7l6-3.5z',
};

export function socialIcon(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return BRAND_ICONS[host] ?? ICONS.share;
  } catch {
    return ICONS.share;
  }
}
