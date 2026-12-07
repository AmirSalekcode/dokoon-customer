import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CASCADE_BUDGET_MS, pickBlocks, runCascade, whenSettled } from './entryCascade';

// KAN-239 (owner): entering the site, the page fills from the top down, block by block, in under a second.

/** An element placed at `top` / `left` (read by the stubbed getBoundingClientRect). */
function el(tag: string, top: number, content: string | Element[] = [], left = 0): HTMLElement {
  const node = document.createElement(tag);
  node.dataset.top = String(top);
  node.dataset.left = String(left);
  if (typeof content === 'string') node.textContent = content;
  else node.append(...content);
  return node;
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = Number((this as HTMLElement).dataset.top ?? 0);
    const left = Number((this as HTMLElement).dataset.left ?? 0);
    return {
      top,
      bottom: top + 40,
      left,
      right: left + 100,
      width: 100,
      height: 40,
      x: left,
      y: top,
    } as DOMRect;
  });
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('pickBlocks', () => {
  it('takes the outermost content blocks on screen, top to bottom, right to left on one row', () => {
    const main = el('main', 0, [
      el('section', 0, [
        el('h1', 10, 'عنوان'),
        el('p', 60, 'متن'),
        el('ul', 120, [
          el('li', 120, [el('p', 130, 'کارت چپ')], 0),
          el('li', 120, [el('p', 130, 'کارت راست')], 300),
        ]),
        el('h2', 900, 'پایین صفحه'),
      ]),
    ]);
    document.body.append(main);
    expect(pickBlocks(main).map((b) => b.textContent)).toEqual(['عنوان', 'متن', 'کارت راست', 'کارت چپ']);
  });
});

describe('runCascade', () => {
  it('animates each block a little later than the one above, all within the budget, leaving nothing behind', () => {
    const header = el('header', 0, 'سربرگ');
    const main = el(
      'main',
      0,
      Array.from({ length: 30 }, (_, i) => el('p', i * 20, `بند ${i}`)),
    );
    document.body.append(header, main);
    const calls: { el: Element; delay: number; fill: string; duration: number }[] = [];
    Element.prototype.animate = vi.fn(function (
      this: Element,
      _k: unknown,
      o?: number | KeyframeAnimationOptions,
    ) {
      const opts = o as KeyframeAnimationOptions;
      calls.push({
        el: this,
        delay: Number(opts.delay),
        fill: String(opts.fill),
        duration: Number(opts.duration),
      });
      return {} as Animation;
    });
    runCascade(main, header);
    expect(calls[0].el.tagName).toBe('HEADER');
    const delays = calls.map((c) => c.delay);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays.slice(1)).size).toBeGreaterThan(5);
    for (const c of calls) {
      expect(c.fill).toBe('backwards');
      expect(c.delay + c.duration).toBeLessThanOrEqual(CASCADE_BUDGET_MS);
    }
    expect(CASCADE_BUDGET_MS).toBeLessThanOrEqual(1000);
  });
});

describe('whenSettled', () => {
  it('waits until the page skeleton is gone, but not for other busy controls', async () => {
    const busyButton = el('button', 0, 'باز');
    busyButton.setAttribute('aria-busy', 'true');
    const skeleton = el('div', 0, '...');
    skeleton.dataset.skeleton = 'grid';
    const main = el('main', 0, [busyButton, skeleton]);
    document.body.append(main);
    const ready = vi.fn();
    const stop = whenSettled(main, ready);
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    skeleton.remove();
    await vi.waitFor(() => expect(ready).toHaveBeenCalledTimes(1));
    stop();
  });
});
