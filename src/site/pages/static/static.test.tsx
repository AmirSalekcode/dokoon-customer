import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter, setAccessCheck } from '../../router/router';
import { axeViolations } from '../../test/axe';
import AboutPage from './AboutPage';
import FaqPage from './FaqPage';
import InstallPage from './InstallPage';
import LegalPage from './LegalPage';
import SocialsPage from './SocialsPage';
import SupportPage from './SupportPage';
import { BRAND } from '@/brand';

// KAN-141 (S3.4): public pages from the server; no made-up numbers, no HTML from the server.
const state = vi.hoisted(() => ({
  demo: false,
  info: {} as unknown,
  content: {} as Record<string, unknown>,
  fail: false,
  customer: 'out' as 'in' | 'out',
  tickets: { items: [], nextCursor: null } as unknown,
  order: null as unknown,
  gets: [] as string[],
}));
vi.mock('../../config/demo', () => ({ loadSiteDemo: async () => (state.demo ? {} : null) }));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: async (path: string, opts?: { params?: { path?: { key?: string } } }) => {
      state.gets.push(path);
      if (state.fail) return { error: { code: 'X', message: 'خطا' } };
      if (path === '/support/info') return { data: state.info };
      if (path === '/support/tickets') return { data: state.tickets };
      if (path === '/orders/{id}') return { data: state.order };
      return { data: state.content[opts!.params!.path!.key!] };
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
  state.tickets = { items: [], nextCursor: null };
  state.order = null;
  state.gets = [];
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
    // KAN-189 (design «ارتباط با ما»): intro and the «راه‌های ارتباطی» heading.
    expect(
      await screen.findByText('هر سؤال یا مشکلی داشتید، از این راه‌ها با ما در تماس باشید.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'راه‌های ارتباطی' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'تماس با تلفن هر روز' })).toHaveAttribute(
      'href',
      'tel:+98310',
    );
    expect(screen.queryByText('بد')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'پرسش؟' }));
    expect(screen.getByText('پاسخ.')).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('lists the social networks under «شبکه‌های اجتماعی» (design)', async () => {
    state.info = {
      socials: [{ title: 'اینستاگرام', handle: '@dokoon', url: 'https://instagram.com/dokoon' }],
    };
    render(<SupportPage />);
    expect(await screen.findByRole('heading', { name: 'شبکه‌های اجتماعی' })).toBeInTheDocument();
    expect(
      screen.getByText(`از اخبار، تخفیف‌ها و جشنواره‌های ${BRAND.name} باخبر شوید.`),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /اینستاگرام/ })).toHaveAttribute(
      'href',
      'https://instagram.com/dokoon',
    );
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

describe('support tickets (KAN-268, D-212)', () => {
  const signIn = () => {
    state.customer = 'in';
    setAccessCheck(() => true);
  };
  const ticket = { id: 't1', number: '2001', status: 'IN_REVIEW', reasonLabel: 'تأخیر', unread: false };

  it('a guest sees the FAQ and the phone; «ثبت تیکت جدید» goes to login and returns to the new ticket', async () => {
    state.info = { phone: '03133330000', faqs: [{ q: 'پرسش؟', a: 'پاسخ.' }] };
    render(<SupportPage />);
    expect(await screen.findByRole('button', { name: 'پرسش؟' })).toBeInTheDocument();
    expect(screen.getByText('برای ثبت و پیگیری تیکت وارد حساب خود شوید.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت جدید' }));
    expect(window.location.pathname + window.location.search).toBe('/login?after=%2Fsupport%2Fnew');
  });

  it('shows no call and offers a ticket when the phone is empty; no hours row when hours are empty', async () => {
    state.info = { phone: null, workingHours: null, faqs: [] };
    const { container } = render(<SupportPage />);
    await screen.findByRole('heading', { name: 'تیکت‌های من' });
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByText(/ساعت پاسخگویی/)).toBeNull();
  });

  it('a signed-in customer sees their tickets and opens one', async () => {
    signIn();
    state.tickets = { items: [ticket], nextCursor: null };
    render(<SupportPage />);
    await userEvent.click(await screen.findByRole('button', { name: /تأخیر/ }));
    expect(window.location.pathname).toBe('/support/tickets/t1');
  });

  it('a signed-in customer with no tickets is told so, and opens the new-ticket page directly', async () => {
    signIn();
    state.tickets = { items: [], nextCursor: null };
    render(<SupportPage />);
    expect(await screen.findByText('هنوز تیکتی ثبت نکرده‌اید.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت جدید' }));
    expect(window.location.pathname + window.location.search).toBe('/support/new');
  });

  it('opened from an order (?order=) the card offers «مشکل این سفارش» with that order id', async () => {
    signIn();
    state.tickets = { items: [], nextCursor: null };
    state.order = { id: 'o1', number: '10301', status: 'PREPARING' };
    window.history.replaceState(null, '', '/support?order=o1');
    stop();
    stop = initRouter();
    render(<SupportPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'مشکل این سفارش' }));
    expect(window.location.pathname + window.location.search).toBe('/support/new?order=o1');
  });

  it('a guest never triggers a tickets request', async () => {
    render(<SupportPage />);
    await screen.findByRole('heading', { name: 'تیکت‌های من' });
    expect(state.gets).not.toContain('/support/tickets');
  });
});

describe('content pages', () => {
  it('renders the server text as headings and paragraphs, never as HTML', async () => {
    state.content.terms = { title: 'قوانین', body: 'مقدمه\n\n## بند اول\n<img src=x>\n\nادامه' };
    const { container } = render(<LegalPage kind="terms" />);
    expect(await screen.findByRole('heading', { level: 2, name: 'بند اول' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('قوانین');
    expect(screen.getByText('<img src=x>').tagName).toBe('P');
    // KAN-189 (design): each section is an accordion under its heading, closed until opened.
    const toggle = screen.getByRole('button', { name: 'بند اول' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('<img src=x>')).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('<img src=x>')).toBeVisible();
    expect(screen.getByText('مقدمه')).toBeVisible();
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

  it('shows the partner terms from /content/partner-terms on /partner-terms (KAN-278, D-250)', async () => {
    window.history.replaceState(null, '', '/partner-terms');
    stop();
    stop = initRouter();
    state.content['partner-terms'] = {
      title: 'قوانین همکاری رستوران‌ها',
      body: '## روش ارسال\nمسئولیت رستوران است.',
    };
    render(<LegalPage />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'قوانین همکاری رستوران‌ها' }),
    ).toBeInTheDocument();
    expect(state.gets).toContain('/content/{key}');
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

  it('about (design «درباره ما و قوانین»): logo and version, text, and the rows to legal and cooperation pages', async () => {
    state.content.about = { body: `${BRAND.name}…` };
    render(<AboutPage />);
    expect(await screen.findByText(`${BRAND.name}…`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'درباره ما و قوانین' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: BRAND.name })).toBeInTheDocument();
    expect(screen.getByText(/^نسخه /)).toBeInTheDocument();
    const rows: [RegExp, string][] = [
      [/قوانین و مقررات/, '/terms'],
      [/حریم خصوصی/, '/privacy'],
      [/سیاست کوکی/, '/cookies'],
      [/شبکه‌های اجتماعی/, '/socials'],
      [/ثبت‌نام رستوران/, '/apply?kind=restaurant'],
      [/همکاری با پیک/, '/apply?kind=courier'],
    ];
    for (const [name, href] of rows) expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    expect(screen.getByRole('link', { name: /سیاست کوکی/ })).toHaveTextContent('کوکی‌های سایت');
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
