import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '@/theme/theme';
import { initRouter, useRouter } from '../../router/router';
import type { SiteConfig } from '../../config/site';
import { readSiteConfig } from '../../config/site';
import { axeViolations } from '../../test/axe';
import { SiteFooter } from './SiteFooter';
import { BRAND } from '@/brand';

// KAN-139 (S3.2) + KAN-182 (design parity, D-188): the design's columns, the seal, the bottom row and the
// light/dark switch; no sample data in production.
const state = vi.hoisted(() => ({ demo: false }));
vi.mock('../../config/demo', () => ({
  loadSiteDemo: async () => (state.demo ? { eNamadPlaceholder: 'seal-placeholder' } : null),
}));

const empty: SiteConfig = readSiteConfig({});
const full = readSiteConfig({
  VITE_SITE_PWA_URL: 'https://app.example.test/',
  VITE_SITE_APK_URL: 'https://dl.example.test/d.apk',
  VITE_SITE_BAZAAR_URL: 'https://bazaar.example.test/x',
  VITE_SITE_MYKET_URL: 'https://myket.example.test/x',
  VITE_SITE_ENAMAD_CODE: '12345:AbC9',
});

beforeEach(() => {
  state.demo = false;
});
afterEach(() => {
  cleanup();
  act(() => useTheme.getState().setMode('system'));
  localStorage.clear();
});

describe('SiteFooter', () => {
  it('has the design columns in order', () => {
    render(<SiteFooter config={empty} />);
    const columns = screen.getAllByRole('heading', { level: 2 }).map((h) => ({
      title: h.textContent,
      links: [...(h.nextElementSibling?.querySelectorAll('a') ?? [])].map((a) => [
        a.textContent,
        a.getAttribute('href'),
      ]),
    }));
    expect(columns).toEqual([
      {
        title: BRAND.name,
        links: [
          ['درباره‌ی ما', '/about'],
          ['ارتباط با ما', '/support'],
          ['سفارش‌ها', '/orders'],
        ],
      },
      {
        title: 'همکاری',
        links: [
          ['ثبت‌نام رستوران', '/apply?kind=restaurant'],
          ['همکاری با پیک', '/apply?kind=courier'],
          ['ورود رستوران‌داران', '/login?after=%2Fpanel'],
          ['نصب اپ', '/#install'],
          ['سؤالات پرتکرار', '/#faq'],
        ],
      },
      {
        title: 'قوانین',
        links: [
          ['قوانین و مقررات', '/terms'],
          ['حریم خصوصی', '/privacy'],
          ['قوانین همکاری رستوران‌ها', '/partner-terms'],
          ['سیاست کوکی', '/cookies'],
        ],
      },
    ]);
  });

  it('writes the copyright year in the Persian calendar and the design tagline', () => {
    render(<SiteFooter config={empty} />);
    expect(screen.getByText(/©/)).toHaveTextContent(
      new RegExp(String.raw`^© ۱۴[۰-۹]{2} ${BRAND.name}\. همه‌ی حقوق محفوظ است\.$`),
    );
    expect(screen.getByText('ساخته‌شده برای شهرهای ما')).toBeInTheDocument();
  });

  it('has no download column, social pills or eNamad item for an empty config', async () => {
    render(<SiteFooter config={full} />);
    cleanup();
    render(<SiteFooter config={empty} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('دریافت اپ')).toBeNull();
    expect(screen.queryByRole('list', { name: 'ما را دنبال کنید' })).toBeNull();
    expect(screen.queryByRole('img', { name: 'نماد اعتماد الکترونیکی' })).toBeNull();
    expect(screen.queryByText('seal-placeholder')).toBeNull();
    for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/^\//);
  });

  it('shows the configured seal with the referrer eNamad checks', () => {
    render(<SiteFooter config={full} />);
    expect(screen.queryByRole('link', { name: 'کافه‌بازار' })).toBeNull();
    const seal = screen.getByRole('img', { name: 'نماد اعتماد الکترونیکی' });
    expect(seal.getAttribute('src')).toBe('https://trustseal.enamad.ir/logo.aspx?id=12345&Code=AbC9');
    expect(seal.closest('a')).toHaveAttribute('href', 'https://trustseal.enamad.ir/?id=12345&Code=AbC9');
  });

  it('opens the cookie settings from «تنظیمات کوکی» (D-189)', async () => {
    window.history.replaceState(null, '', '/about');
    const stop = initRouter();
    render(<SiteFooter config={empty} />);
    await userEvent.click(screen.getByRole('button', { name: 'تنظیمات کوکی' }));
    expect(useRouter.getState().url).toBe('/about?dlg=cookies');
    stop();
  });

  it('switches between the light and the dark theme', async () => {
    render(<SiteFooter config={empty} />);
    await userEvent.click(screen.getByRole('button', { name: 'حالت تیره' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('dk-theme')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'حالت روشن' }));
    expect(document.documentElement).not.toHaveAttribute('data-theme');
    expect(screen.getByRole('button', { name: 'حالت تیره' })).toHaveFocus();
  });

  it('draws the big logo as decoration only', () => {
    const { container } = render(<SiteFooter config={empty} />);
    expect(screen.getAllByRole('img', { name: BRAND.name })).toHaveLength(1);
    expect(container.querySelector('svg[aria-hidden="true"] use')).toHaveAttribute('href', '#dk-logo');
  });

  it('shows the seal placeholder only in a demo build without a real code', async () => {
    state.demo = true;
    render(<SiteFooter config={empty} />);
    await waitFor(() => expect(screen.getByText('seal-placeholder')).toBeInTheDocument());
    cleanup();
    render(<SiteFooter config={full} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('seal-placeholder')).toBeNull();
  });

  it('ignores a malformed eNamad code', () => {
    expect(readSiteConfig({ VITE_SITE_ENAMAD_CODE: '<script>' }).enamad).toBeUndefined();
    expect(readSiteConfig({ VITE_SITE_ENAMAD_CODE: '1&x=2:abc' }).enamad).toBeUndefined();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<SiteFooter config={full} />);
    expect(await axeViolations(container)).toEqual([]);
  });
});
