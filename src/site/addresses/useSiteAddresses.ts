import { create } from 'zustand';
import type { Address, AddressInput } from '@/api/types';
import { rememberPlace } from '@/lib/place';
import { readJson, writeJson } from '@/lib/storage';
import { siteApi } from '../auth/session';

/** Same key as the customer app: the last chosen delivery address id (not personal data). */
const KEY = 'dk-address';

interface State {
  list: Address[];
  loaded: boolean;
  failed: boolean;
  selectedId: string | null;
  load: () => Promise<void>;
  select: (id: string) => void;
  /** POST /addresses; a 422 (outside the zone) comes back as its message. */
  add: (input: AddressInput) => Promise<{ ok: true; address: Address } | { ok: false; message: string }>;
  remove: (id: string) => Promise<boolean>;
  clear: () => void;
}

/** The customer app's address store on the site's cookie-session client (KAN-152). */
export const useSiteAddresses = create<State>((set, get) => ({
  list: [],
  loaded: false,
  failed: false,
  selectedId: readJson<string | null>(KEY, null),
  load: async () => {
    try {
      const { data } = await siteApi().GET('/addresses', { params: { query: { limit: 50 } } });
      if (!data) throw new Error('no data');
      const sel = get().selectedId;
      const list = data.items ?? [];
      const selectedId = list.some((a) => a.id === sel) ? sel : (list[0]?.id ?? null);
      writeJson(KEY, selectedId);
      set({ list, loaded: true, failed: false, selectedId });
    } catch {
      set({ loaded: true, failed: true });
    }
  },
  select: (id) => {
    writeJson(KEY, id);
    set({ selectedId: id });
  },
  add: async (input) => {
    try {
      const { data, error } = await siteApi().POST('/addresses', { body: input });
      if (error !== undefined || !data) {
        const message = (error as { message?: string } | undefined)?.message;
        return { ok: false, message: message || 'ذخیره‌ی آدرس انجام نشد. دوباره تلاش کنید.' };
      }
      writeJson(KEY, data.id ?? null);
      set({ list: [...get().list, data], selectedId: data.id ?? null, loaded: true, failed: false });
      return { ok: true, address: data };
    } catch (err) {
      const message = (err as { message?: string } | undefined)?.message;
      return {
        ok: false,
        message: message && /[آ-ی]/.test(message) ? message : 'اتصال برقرار نشد. دوباره تلاش کنید.',
      };
    }
  },
  remove: async (id) => {
    try {
      const { error } = await siteApi().DELETE('/addresses/{id}', { params: { path: { id } } });
      if (error !== undefined) return false;
      const list = get().list.filter((a) => a.id !== id);
      const selectedId = get().selectedId === id ? (list[0]?.id ?? null) : get().selectedId;
      writeJson(KEY, selectedId);
      set({ list, selectedId });
      return true;
    } catch {
      return false;
    }
  },
  clear: () => {
    writeJson(KEY, null);
    set({ list: [], loaded: false, failed: false, selectedId: null });
  },
}));

useSiteAddresses.subscribe(rememberPlace);

export const selectedSiteAddress = (st: Pick<State, 'list' | 'selectedId'>) =>
  st.list.find((a) => a.id === st.selectedId) ?? null;
