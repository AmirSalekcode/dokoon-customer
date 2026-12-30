import { create } from 'zustand';
import { panelApi, type PanelApi } from '../api/client';
import { businessError, type BusinessError } from '../api/errors';
import type { RestaurantSettings } from '../api/types';
import { showFullPageError } from '../errors/fullPage';

const AVAILABILITY_FAILED = 'وضعیت پیک ذخیره نشد؛ دوباره تلاش کنید';
const SAVE_FAILED = 'تنظیمات ذخیره نشد؛ دوباره تلاش کنید';

interface SettingsState {
  settings: RestaurantSettings | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** `GET /r/settings`; quiet = no full-page error (a screen that only needs a hint from it). */
  load: (api?: PanelApi, opts?: { quiet?: boolean }) => Promise<void>;
  /** `PUT /r/settings`; resolves null when saved, else the error to show inline (message + 422 fields). */
  save: (next: RestaurantSettings, api?: PanelApi) => Promise<BusinessError | null>;
  /** `PUT /r/courier-availability` (D-248); resolves null when saved, else the error to show. */
  setCourierAvailable: (available: boolean, api?: PanelApi) => Promise<BusinessError | null>;
  reset: () => void;
}

/** Delivery & payment settings (delivery method, own-courier fee/radius, cash, extras, default prep range). */
export const useSettings = create<SettingsState>((set, get) => ({
  settings: null,
  status: 'idle',

  load: async (api = panelApi(), opts = {}) => {
    set({ status: 'loading' });
    try {
      const { data, error } = await api.GET('/r/settings');
      if (error !== undefined || !data) throw error ?? new Error('empty settings');
      set({ settings: data, status: 'ready' });
    } catch (e) {
      set({ status: 'error' });
      if (!opts.quiet) showFullPageError(e, () => void get().load(api));
    }
  },

  save: async (next, api = panelApi()) => {
    // Only the fields this app edits: the answer also carries read-only ones and the server's older
    // `defaultCourier`, which refuses a new delivery method when it is sent back unchanged.
    const body = {
      allowCash: next.allowCash,
      allowExtras: next.allowExtras,
      etaMin: next.etaMin,
      etaMax: next.etaMax,
      deliveryProvider: next.deliveryProvider,
      ownCourierFee: next.ownCourierFee,
      ownCourierRadiusKm: next.ownCourierRadiusKm,
      fallbackToLoghmechi: next.fallbackToLoghmechi,
    };
    try {
      const { error } = await api.PUT('/r/settings', { body });
      if (error !== undefined) return businessError(error) ?? { code: 'UNKNOWN', message: SAVE_FAILED };
      set({ settings: { ...get().settings, ...body }, status: 'ready' });
      return null;
    } catch (e) {
      showFullPageError(e, () => void get().save(next, api));
      return { code: 'NETWORK', message: SAVE_FAILED };
    }
  },

  setCourierAvailable: async (available, api = panelApi()) => {
    try {
      const { data, error } = await api.PUT('/r/courier-availability', { body: { available } });
      if (error !== undefined || !data)
        return businessError(error) ?? { code: 'UNKNOWN', message: AVAILABILITY_FAILED };
      set({ settings: { ...get().settings, ...data }, status: 'ready' });
      return null;
    } catch {
      return { code: 'NETWORK', message: AVAILABILITY_FAILED };
    }
  },

  reset: () => set({ settings: null, status: 'idle' }),
}));

/** Default prep range bounds (contract: 5..120), step 5. */
export const ETA_MIN = 5;
export const ETA_MAX = 120;
const ETA_STEP = 5;

/**
 * One ± step of the default prep range that never leaves 5..120 and keeps max ≥ min: raising the
 * minimum past the maximum pushes the maximum along, lowering the maximum below the minimum pulls it down.
 */
export function stepEta(min: number, max: number, which: 'min' | 'max', dir: 1 | -1) {
  const clamp = (v: number) => Math.min(ETA_MAX, Math.max(ETA_MIN, v));
  if (which === 'min') {
    const etaMin = clamp(min + dir * ETA_STEP);
    return { etaMin, etaMax: Math.max(max, etaMin) };
  }
  const etaMax = clamp(max + dir * ETA_STEP);
  return { etaMin: Math.min(min, etaMax), etaMax };
}
