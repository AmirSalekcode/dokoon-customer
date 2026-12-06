import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '@/ui/toast';
import { initRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import AboutPage from './AboutPage';
import FaqPage from './FaqPage';
import InstallPage from './InstallPage';
import LegalPage from './LegalPage';
import SocialsPage from './SocialsPage';
import SupportPage from './SupportPage';

// KAN-141 (S3.4): public pages from the server; no made-up numbers, no HTML from the server.
const state = vi.hoisted(() => ({
  demo: false,
  info: {} as unknown,
  content: {} as Record<string, unknown>,
  fail: false,
  customer: 'out' as 'in' | 'out',
  sent: [] as unknown[],
  postError: undefined as unknown,
}));
vi.mock('../../config/demo', () => ({ loadSiteDemo: async () => (state.demo ? {} : null) }));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async (path: string, opts?: { params?: { path?: { key?: string } } }) => {
      if (state.fail) return { error: { code: 'X', message: 'خطا' } };
      return { data: path === '/support/info' ? state.info : state.content[opts!.params!.path!.key!] };
    },
    POST: async (_path: string, opts: { body: unknown }) => {
      state.sent.push(opts.body);
      return state.postError === undefined ? { data: undefined } : { error: state.postError };
    },
  }),
  useSiteSession: <T,>(pick: (st: { customer: string }) => T) => pick({ customer: state.customer }),
}));

let stop: () => void;
beforeEach(() => {
  state.demo = false;
  state.fail = false;
  state.info = {};
  state.content = {};
  state.customer = 'out';
  state.sent = [];
  state.postError = undefined;
  useToast.setState({ toasts: [] });
  window.history.replaceState(null, '', '/support');
  stop = initRouter();
});
afterEach(() => {
  cleanup();
  stop();
});

describe('support', () => {
  it('says «به‌زودی» and shows no number when nothing is configured', async () => {
    const { container } = render(<SupportPage />);
    expect(await screen.findByRole('heading', { name: 'به‌زودی' })).toBeInTheDocument();
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
    expect(container.textContent).not.toMatch(/[۰-۹]{5}/);
  });

  it('lists the contacts of the server with safe addresses, and the questions', async () => {
    state.info = {
      contacts: [
        { title: 'تلفن', sub: 'هر روز', href: 'tel:+98310' },
        { title: 'بد', href: 'javascript:alert(1)' },
      ],
      faqs: [{ q: 'پرسش؟', a: 'پاسخ.' }],
    };
    const { container } = render(<SupportPage />);
    expect(await screen.findByRole('link', { name: 'تماس با تلفن هر روز' })).toHaveAttribute(
      'href',
      'tel:+98310',
    );
    expect(screen.queryByText('بد')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'پرسش؟' }));
    expect(screen.getByText('پاسخ.')).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('offers a retry when the server fails', async () => {
    state.fail = true;
    render(<SupportPage />);
    const retry = await screen.findByRole('button', { name: /تلاش/ });
    state.fail = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'به‌زودی' })).toBeInTheDocument();
  });
});

describe('support message (KAN-177)', () => {
  const box = () => screen.findByLabelText('پیام شما');
  const send = () => screen.getByRole('button', { name: 'ارسال پیام' });

  it('sends the trimmed message of a signed-in customer and empties the box', async () => {
    state.customer = 'in';
    render(<SupportPage />);
    await userEvent.type(await box(), '  سفارشم دیر رسید  ');
    await userEvent.click(send());
    expect(state.sent).toEqual([{ text: 'سفارشم دیر رسید' }]);
    expect(await box()).toHaveValue('');
    expect(useToast.getState().toasts[0]?.text).toBe('پیام شما ارسال شد');
  });

  it('keeps the button off while the box is blank', async () => {
    state.customer = 'in';
    render(<SupportPage />);
    await userEvent.type(await box(), '   ');
    expect(send()).toBeDisabled();
  });

  it('asks a guest to sign in first and comes back here after it', async () => {
    render(<SupportPage />);
    await userEvent.type(await box(), 'سلام');
    await userEvent.click(send());
    expect(state.sent).toEqual([]);
    expect(window.location.pathname + window.location.search).toBe('/login?after=%2Fsupport');
  });

  it("shows the server's message when sending fails, and keeps the text", async () => {
    state.customer = 'in';
    state.postError = { code: 'RATE_LIMITED', message: 'تعداد درخواست‌ها زیاد است.' };
    const { container } = render(<SupportPage />);
    await userEvent.type(await box(), 'سلام');
    await userEvent.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent('تعداد درخواست‌ها زیاد است.');
    expect(await box()).toHaveValue('سلام');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('content pages', () => {
  it('renders the server text as headings and paragraphs, never as HTML', async () => {
    state.content.terms = { title: 'قوانین', body: 'مقدمه\n\n## بند اول\n<img src=x>\n\nادامه' };
    const { container } = render(<LegalPage kind="terms" />);
    expect(await screen.findByRole('heading', { level: 2, name: 'بند اول' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('قوانین');
    expect(screen.getByText('<img src=x>').tagName).toBe('P');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByText('پیش‌نویس', { exact: false })).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('labels the text as a draft in demo builds only', async () => {
    state.demo = true;
    state.content.privacy = { title: 'حریم خصوصی', body: 'متن' };
    render(<LegalPage kind="privacy" />);
    expect(await screen.findByText(/پیش‌نویس/)).toBeInTheDocument();
  });

  it('shows the cookie policy from /content/cookies (KAN-183)', async () => {
    state.content.cookies = { title: 'سیاست کوکی', body: '## کوکی چیست؟\nفایل‌های کوچک' };
    render(<LegalPage kind="cookies" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'سیاست کوکی' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'کوکی چیست؟' })).toBeInTheDocument();
  });

  it('says so when there is no text yet', async () => {
    state.content.terms = { body: '' };
    render(<LegalPage kind="terms" />);
    expect(await screen.findByRole('heading', { name: 'به‌زودی' })).toBeInTheDocument();
  });

  it('about links to the legal pages and social networks', async () => {
    state.content.about = { title: 'درباره‌ی دکون', body: 'دکون…' };
    render(<AboutPage />);
    expect(await screen.findByText('دکون…')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'قوانین و مقررات' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'حریم خصوصی' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'شبکه‌های اجتماعی' })).toHaveAttribute('href', '/socials');
  });
});

describe('socials, faq and install', () => {
  it('shows one outgoing card per network', async () => {
    state.info = { socials: [{ title: 'تلگرام', handle: '@x', url: 'https://t.me/x' }] };
    render(<SocialsPage />);
    expect(await screen.findByRole('link', { name: 'دنبال کردن تلگرام' })).toHaveAttribute(
      'href',
      'https://t.me/x',
    );
  });

  it('has empty states without networks or questions', async () => {
    render(<SocialsPage />);
    expect(await screen.findByRole('heading', { name: 'به‌زودی' })).toBeInTheDocument();
    cleanup();
    render(<FaqPage />);
    expect(await screen.findByRole('heading', { name: 'به‌زودی' })).toBeInTheDocument();
  });

  it('shows the install guide with a back button', async () => {
    const { container } = render(<InstallPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('راهنمای نصب');
    expect(screen.getByRole('tab', { name: 'آیفون' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'بازگشت' })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});
