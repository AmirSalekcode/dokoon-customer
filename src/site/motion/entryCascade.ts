/**
 * Top-down entrance of a page (KAN-239, owner): the header drops in, then the blocks on screen rise one
 * after another from the top, right to left on a row, the whole run under a second. Web Animations with
 * `fill: 'backwards'`, so nothing (no transform) is left on the page once it has run (see KAN-192).
 */

/** The whole entrance (last delay + its animation) always fits in this. */
export const CASCADE_BUDGET_MS = 900;
const BLOCK_MS = 460;
const MAX_STEP_MS = 60;
const MAX_BLOCKS = 18;
/** How long to wait for a page's skeleton to go before animating anyway. */
const SETTLE_TIMEOUT_MS = 4000;

/** Content blocks; the outermost match wins, so a card rises as one piece. */
const BLOCKS = [
  'h1',
  'h2',
  'h3',
  'p',
  'li',
  'article',
  'figure',
  'form',
  'nav',
  'table',
  'img',
  'label',
  'input',
  'textarea',
  'select',
  'button',
  'a',
  '[role="tablist"]',
  '[role="tabpanel"]',
  '[role="status"]',
].join(',');

/** Blocks of `root` that are on screen now, in reading order. */
export function pickBlocks(root: Element): HTMLElement[] {
  const height = window.innerHeight || 800;
  const found = Array.from(root.querySelectorAll<HTMLElement>(BLOCKS)).filter(
    (el) => !el.parentElement?.closest(BLOCKS) || !root.contains(el.parentElement.closest(BLOCKS)),
  );
  return found
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.bottom > 0 && box.top < height && (box.width > 0 || box.height > 0))
    .sort((a, b) => Math.round(a.box.top / 8) - Math.round(b.box.top / 8) || b.box.right - a.box.right)
    .slice(0, MAX_BLOCKS)
    .map(({ el }) => el);
}

const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(18px) scale(0.985)' },
  { opacity: 1, transform: 'none' },
];
const DROP: Keyframe[] = [
  { opacity: 0, transform: 'translateY(-12px)' },
  { opacity: 1, transform: 'none' },
];
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Plays the entrance on the blocks of `root` (and on `header` first, when given). */
export function runCascade(root: Element, header?: Element | null): void {
  const blocks = pickBlocks(root);
  const lead = header ? 1 : 0;
  const total = blocks.length + lead;
  const step = Math.min(MAX_STEP_MS, (CASCADE_BUDGET_MS - BLOCK_MS) / Math.max(1, total - 1));
  const play = (el: Element, frames: Keyframe[], i: number) => {
    if (typeof el.animate !== 'function') return;
    el.animate(frames, { duration: BLOCK_MS, delay: Math.floor(step * i), easing: EASE, fill: 'backwards' });
  };
  if (header) play(header, DROP, 0);
  blocks.forEach((el, i) => play(el, RISE, i + lead));
}

/** A page skeleton (site) or the shared loading state; other busy controls do not hold the entrance. */
const SKELETON = '[data-skeleton], [role="status"][aria-busy="true"]';
const busy = (root: Element) => !!root.querySelector(SKELETON);

/**
 * Calls `ready` once `root` holds the page itself rather than its loading skeleton (at once if it already
 * does, at the latest after a few seconds). Returns a cancel function.
 */
export function whenSettled(root: Element, ready: () => void): () => void {
  if (!busy(root)) {
    ready();
    return () => {};
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    clearTimeout(timer);
    ready();
  };
  const observer = new MutationObserver(() => {
    if (!busy(root)) finish();
  });
  observer.observe(root, { childList: true, subtree: true });
  const timer = setTimeout(finish, SETTLE_TIMEOUT_MS);
  return () => {
    done = true;
    observer.disconnect();
    clearTimeout(timer);
  };
}
