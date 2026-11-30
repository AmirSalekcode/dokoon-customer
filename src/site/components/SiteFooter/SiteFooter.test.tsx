import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '../../config/site';
import { readSiteConfig } from '../../config/site';
import { axeViolations } from '../../test/axe';
import { SiteFooter } from './SiteFooter';

// KAN-139 (S3.2): footer links, social networks and downloads from config/server; no sample data in production.
const state = vi.hoisted(() => ({ demo: false, socials: [] as unknown[] }));
vi.mock('../../config/demo', () => ({
  loadSiteDemo: async () => (state.demo ? { eNamadPlaceholder: 'seal-placeholder' } : null),
}));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({ GET: async () => ({ data: { socials: state.socials } }) }),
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
  state.socials = [];
});
afterEach(cleanup);

describe('SiteFooter', () => {
  it('links to the public pages', () => {
    render(<SiteFooter config={empty} />);
    const links: [string, string][] = [
      ['درباره‌ی ما', '/about'],
      ['ارتباط با ما', '/support'],
      ['ثبت‌نام رستوران', '/apply?kind=restaurant'],
      ['همکاری با پیک', '/apply?kind=courier'],
      ['ورود رستوران‌داران', '/login?after=%2Fpanel'],
      ['نصب اپ', '/install'],
      ['سؤالات پرتکرار', '/faq'],
      ['قوانین و مقررات', '/terms'],
      ['حریم خصوصی', '/privacy'],
      ['شبکه‌های اجتماعی', '/socials'],
    ];
    for (const [name, href] of links)
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  });

  it('writes the copyright year in the Persian calendar', () => {
    render(<SiteFooter config={empty} />);
    expect(screen.getByText(/©/)).toHaveTextContent(/© ۱۴[۰-۹]{2} دکون/);
  });

  it('renders no download, social or eNamad item for an empty config', async () => {
    render(<SiteFooter config={empty} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('دریافت اپ')).toBeNull();
    expect(screen.queryByRole('list', { name: 'ما را دنبال کنید' })).toBeNull();
    expect(screen.queryByRole('img', { name: 'نماد اعتماد الکترونیکی' })).toBeNull();
    expect(screen.queryByText('seal-placeholder')).toBeNull();
    for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/^\//);
  });

  it('renders the configured downloads and the seal, opening them safely', () => {
    render(<SiteFooter config={full} />);
    const downloads: [string, string][] = [
      ['نسخه‌ی وب', 'https://app.example.test/'],
      ['دانلود مستقیم APK', 'https://dl.example.test/d.apk'],
      ['کافه‌بازار', 'https://bazaar.example.test/x'],
      ['مایکت', 'https://myket.example.test/x'],
    ];
    for (const [name, href] of downloads) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    const seal = screen.getByRole('img', { name: 'نماد اعتماد الکترونیکی' });
    expect(seal.getAttribute('src')).toBe('https://trustseal.enamad.ir/logo.aspx?id=12345&Code=AbC9');
    expect(seal.closest('a')).toHaveAttribute('href', 'https://trustseal.enamad.ir/?id=12345&Code=AbC9');
  });

  it('shows the social networks of the server, only with a safe web address', async () => {
    state.socials = [
      { title: 'تلگرام', handle: '@x', url: 'https://t.example.test/x' },
      { title: 'بد', handle: '@y', url: 'javascript:alert(1)' },
    ];
    render(<SiteFooter config={empty} />);
    const list = await screen.findByRole('list', { name: 'ما را دنبال کنید' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://t.example.test/x');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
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
