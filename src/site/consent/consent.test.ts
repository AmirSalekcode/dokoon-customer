import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConsentStore, SITE_CONSENT_KEY } from './consent';

// KAN-183 (D-189): the stored cookie choice — all, necessary only, or not chosen yet.
describe('consent store', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts unchosen and remembers a choice', () => {
    const store = createConsentStore();
    expect(store.getState().choice).toBeNull();
    store.getState().choose('all');
    expect(store.getState().choice).toBe('all');
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBe('all');
    expect(createConsentStore().getState().choice).toBe('all');
  });

  it('reads the old one-button acknowledgement as «necessary only»', () => {
    localStorage.setItem(SITE_CONSENT_KEY, '1');
    expect(createConsentStore().getState().choice).toBe('necessary');
  });

  it('ignores an unknown stored value', () => {
    localStorage.setItem(SITE_CONSENT_KEY, '<x>');
    expect(createConsentStore().getState().choice).toBeNull();
  });

  it('forgets the choice on reset', () => {
    const store = createConsentStore();
    store.getState().choose('necessary');
    store.getState().reset();
    expect(store.getState().choice).toBeNull();
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBeNull();
  });

  it('still works when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const store = createConsentStore();
    store.getState().choose('all');
    expect(store.getState().choice).toBe('all');
  });
});
