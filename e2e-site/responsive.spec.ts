import type { Page } from '@playwright/test';
import type { RouteName } from '../src/site/router/routes';
import { expect, sideScroll, test } from './lib/fixtures';
import { CUSTOMER_PHONE, MOCK_CODE } from './lib/pages';
import { openRoute, PROBES } from './lib/routes';

/**
 * KAN-178 (S13.2): every page at 390 / 768 / 1280 has no sideways scroll; on phones every touch target is at
 * least 48×48 (CLAUDE.md rule 12); the keyboard reaches and works the header, an overlay and a form, with a
 * visible focus ring.
 */

/**
 * Controls smaller than 48px on a phone, as readable lines. Inline links inside running text are the WCAG
 * 2.5.8 «inline» exception; a visually hidden native input counts by its label's box (the label is the target).
 */
const smallTargets = (page: Page) =>
  page.evaluate(() => {
    const MIN = 48;
    const sel =
      'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=radio], [role=checkbox], [role=link]';
    const out: string[] = [];
    /**
     * The element's box joined with an absolutely positioned ::before/::after (a bigger hit area, e.g. a
     * switch's `inset: -8px 0`, or a card title's link stretched over the card).
     */
    const hitBox = (el: HTMLElement) => {
      const own = el.getBoundingClientRect();
      let [l, t, r, b] = [own.left, own.top, own.right, own.bottom];
      const cb = getComputedStyle(el).position !== 'static' ? el : (el.offsetParent as HTMLElement | null);
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (ps.content === 'none' || ps.position !== 'absolute' || !cb) continue;
        const sides = [ps.left, ps.top, ps.right, ps.bottom].map((v) =>
          v.endsWith('px') ? parseFloat(v) : NaN,
        );
        if (sides.some(Number.isNaN)) continue;
        const c = cb.getBoundingClientRect();
        l = Math.min(l, c.left + sides[0]);
        t = Math.min(t, c.top + sides[1]);
        r = Math.max(r, c.right - sides[2]);
        b = Math.max(b, c.bottom - sides[3]);
      }
      return { width: r - l, height: b - t };
    };
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('[hidden], [inert], [aria-hidden="true"]')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      let box = hitBox(el);
      // The skip link and other visually hidden controls (1px, clipped) are not touch targets.
      if (box.width <= 1 || box.height <= 1) {
        const label = (el as HTMLInputElement).labels?.[0];
        if (!label) continue;
        const lb = label.getBoundingClientRect();
        box = { width: lb.width, height: lb.height };
      }
      if (el.tagName === 'A' && style.display === 'inline' && el.closest('p, li')) continue;
      // A control inside a bigger control's box (a text link stretched over a card) uses that box.
      const host = el.closest('label');
      if (host && el !== host) {
        const hb = host.getBoundingClientRect();
        if (hb.width >= MIN && hb.height >= MIN) continue;
      }
      if (box.width + 0.5 < MIN || box.height + 0.5 < MIN) {
        const name = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? '';
        out.push(`${el.tagName.toLowerCase()} «${name}» ${Math.round(box.width)}×${Math.round(box.height)}`);
      }
    }
    return out;
  });

for (const name of Object.keys(PROBES) as RouteName[]) {
  test(`${name}: no sideways scroll; phone targets ≥ 48px`, async ({ page, baseURL }) => {
    await openRoute(page, baseURL!, name);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    if (page.viewportSize()!.width < 768) expect(await smallTargets(page)).toEqual([]);
  });
}

/** The outline or box shadow that shows where the keyboard is. */
const focusRing = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'none';
    const st = getComputedStyle(el);
    // A search field draws its ring on the whole field (focus-within), not on the bare input.
    const card = el.closest<HTMLElement>('[class*="_card_"], [role="search"]');
    const cardSt = card ? getComputedStyle(card) : null;
    const ring = (s: CSSStyleDeclaration | null) =>
      s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none');
    return ring(st) || ring(cardSt) ? 'visible' : 'none';
  });

test.describe('keyboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('dk-site-intro', '1'));
  });

  test('the skip link and the header are reached with Tab, each with a visible focus ring', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('[data-route="home"]')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'پرش به محتوا' })).toBeFocused();
    expect(await focusRing(page)).toBe('visible');
    // Tab moves on through the header until «ورود», every stop showing where it is.
    const login = page.getByRole('banner').getByRole('link', { name: 'ورود / ثبت‌نام' });
    for (let i = 0; i < 20 && !(await login.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
      expect(await focusRing(page)).toBe('visible');
    }
    await expect(login).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('a food card opens its sheet with Enter; Escape closes it and focus comes back', async ({ page }) => {
    await page.goto('/r/naghsh');
    const card = page.getByRole('link', { name: 'چلو کباب کوبیده' }).first();
    await card.focus();
    expect(await focusRing(page)).toBe('visible');
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/\?food=/);
    // Focus is inside the sheet while it is open (the sheet moves it there after it renders).
    await expect.poll(() => sheet.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(page).not.toHaveURL(/\?food=/);
    await expect(card).toBeFocused();
  });

  test('the sign-in form is completed with the keyboard only', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('شماره‌ی موبایل').focus();
    await page.keyboard.type(CUSTOMER_PHONE);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('checkbox')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByRole('checkbox')).toBeChecked();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'کد تأیید' })).toBeVisible();
    await expect(page.getByLabel('کد تأیید')).toBeFocused();
    await page.keyboard.type(MOCK_CODE);
    await expect(page).toHaveURL(/\/$/);
  });
});
