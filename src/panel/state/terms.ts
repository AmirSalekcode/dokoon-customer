import { create } from 'zustand';
import { panelApi, type PanelApi } from '../api/client';
import { businessError, type BusinessError } from '../api/errors';
import type { PartnerTerms } from '../api/types';
import { useRestaurant } from './restaurant';

const ACCEPT_FAILED = 'پذیرش ثبت نشد؛ دوباره تلاش کنید';

interface TermsState {
  terms: PartnerTerms | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** `GET /r/terms` (readable before sign-in, D-250). The text is the owner's, written in the admin panel. */
  load: (api?: PanelApi) => Promise<void>;
  /** `POST /r/terms/accept {version}`; null = accepted, else the message to show. */
  accept: (api?: PanelApi) => Promise<BusinessError | null>;
  reset: () => void;
}

export const useTerms = create<TermsState>((set, get) => ({
  terms: null,
  status: 'idle',

  load: async (api = panelApi()) => {
    set({ status: 'loading' });
    try {
      const { data, error } = await api.GET('/r/terms');
      if (error !== undefined || !data) throw error ?? new Error('empty terms');
      set({ terms: data, status: 'ready' });
    } catch {
      set({ status: 'error' });
    }
  },

  accept: async (api = panelApi()) => {
    const version = get().terms?.version;
    if (!version) return { code: 'UNKNOWN', message: ACCEPT_FAILED };
    try {
      const { data, error } = await api.POST('/r/terms/accept', { body: { version } });
      if (error !== undefined || !data) {
        const b = businessError(error);
        // A newer version was published while the text was open: show the new text, then ask again.
        if (b?.code === 'TERMS_VERSION_MISMATCH') void get().load(api);
        return b ?? { code: 'UNKNOWN', message: ACCEPT_FAILED };
      }
      useRestaurant.setState({ profile: data });
      return null;
    } catch {
      return { code: 'NETWORK', message: ACCEPT_FAILED };
    }
  },

  reset: () => set({ terms: null, status: 'idle' }),
}));
