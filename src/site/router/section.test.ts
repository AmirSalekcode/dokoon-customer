import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter, useRouter } from './router';
import { goSection, scrollToInitialHash, scrollToSection } from './section';

// KAN-181: header/footer links to home sections (design anchors #install, #faq).
let stop: () => void;
beforeEach(() => {
  window.scrollTo = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
});
afterEach(() => {
  stop?.();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const section = (id: string) => {
  const el = document.createElement('section');
  el.id = id;
  el.scrollIntoView = vi.fn();
  document.body.append(el);
  return el;
};

describe('home sections', () => {
  it('scrolls to a section already on the page', () => {
    window.history.replaceState(null, '', '/');
    stop = initRouter();
    const el = section('faq');
    goSection('faq');
    expect(el.scrollIntoView).toHaveBeenCalled();
    expect(useRouter.getState().url).toBe('/');
  });

  it('goes home first, then scrolls once the section renders', async () => {
    window.history.replaceState(null, '', '/offers');
    stop = initRouter();
    goSection('install');
    expect(useRouter.getState().match?.name).toBe('home');
    const el = section('install');
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalled());
  });

  it('ignores ids that are not plain words', () => {
    const el = section('x');
    el.id = 'a b';
    scrollToSection('a b');
    expect(el.scrollIntoView).not.toHaveBeenCalled();
  });

  it('follows the hash of the first URL', async () => {
    window.history.replaceState(null, '', '/#faq');
    const el = section('faq');
    scrollToInitialHash();
    await vi.waitFor(() => expect(el.scrollIntoView).toHaveBeenCalled());
  });
});
