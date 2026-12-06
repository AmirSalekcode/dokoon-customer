import { create } from 'zustand';
import { readStorage, writeStorage } from '@/lib/storage';

export const SITE_CONSENT_KEY = 'dk-site-consent';

/** The visitor's cookie choice (D-189): every cookie, or the essential ones only. */
export type Consent = 'all' | 'necessary';

/** '1' is the old one-button notice (D-160): it allowed essential cookies only. */
function saved(): Consent | null {
  const v = readStorage(SITE_CONSENT_KEY);
  if (v === 'all' || v === 'necessary') return v;
  return v === '1' ? 'necessary' : null;
}

interface ConsentState {
  /** null until the visitor chooses: the banner is shown. */
  choice: Consent | null;
  choose: (c: Consent) => void;
  /** Forget the choice, so the banner asks again. */
  reset: () => void;
}

/**
 * Factory for tests. The site has no analytics tool yet, so «تحلیلی» only records the choice; adding one is
 * an owner decision (D-189, release checklist) and must read `choice === 'all'` first.
 */
export function createConsentStore() {
  return create<ConsentState>((set) => ({
    choice: saved(),
    choose: (choice) => {
      writeStorage(SITE_CONSENT_KEY, choice);
      set({ choice });
    },
    reset: () => {
      writeStorage(SITE_CONSENT_KEY, null);
      set({ choice: null });
    },
  }));
}

export const useConsent = createConsentStore();
