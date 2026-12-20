import { create } from 'zustand';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';

type Pause = components['schemas']['CityPause'];

/**
 * Cities where ordering is paused (KAN-237). The header banner reads it; the settings page reloads it after a
 * change. A failed load keeps the last known list (the banner is a hint, never the only place to see it).
 */
export const usePauses = create<{ items: Pause[]; load: () => Promise<void> }>((set) => ({
  items: [],
  load: async () => {
    try {
      const { data } = await adminApi().GET('/admin/settings/order-pauses');
      if (data) set({ items: data.items });
    } catch {
      /* keep the last list */
    }
  },
}));
