import { go, useRouter } from './router';

/** Section ids that may come from a URL hash (`/#install`). */
const SAFE_ID = /^[A-Za-z][\w-]*$/;
/** The page may still be loading (lazy chunk, data): look for the section for about two seconds. */
const TRIES = 120;

/** Fired with the id each time a section link is followed, so a section can react (open a tab). */
export const SECTION_EVENT = 'dk-section';

const smooth = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Scrolls a section of the current page into view once it exists. */
export function scrollToSection(id: string, tries = TRIES) {
  if (!SAFE_ID.test(id)) return;
  const el = document.getElementById(id);
  if (el) {
    window.dispatchEvent(new CustomEvent(SECTION_EVENT, { detail: id }));
    el.scrollIntoView?.({ behavior: smooth() ? 'smooth' : 'auto', block: 'start' });
    return;
  }
  if (tries > 0) window.requestAnimationFrame(() => scrollToSection(id, tries - 1));
}

/**
 * Opens a section of the home page (design: «نصب اپ» → `#install`, «سؤالات پرتکرار» → `#faq`), going home
 * first when needed. The URL stays `/`: the router does not keep hashes.
 */
export function goSection(id: string) {
  if (useRouter.getState().match?.name !== 'home') go('home');
  scrollToSection(id);
}

/** A first visit to `/#install` scrolls there after the page has rendered. */
export function scrollToInitialHash() {
  const id = window.location.hash.slice(1);
  if (id) scrollToSection(id);
}
