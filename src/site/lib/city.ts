import { create } from 'zustand';
import { readStorage, writeStorage } from '@/lib/storage';

const KEY = 'dk-site-city';

/** The visitor's city on the public site: remembered on this device, used by the lists and forms. */
export const useSiteCity = create<{ cityId?: string; setCity: (cityId: string) => void }>((set) => ({
  cityId: readStorage(KEY) ?? undefined,
  setCity: (cityId) => {
    writeStorage(KEY, cityId);
    set({ cityId });
  },
}));
