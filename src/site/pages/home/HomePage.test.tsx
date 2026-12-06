import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOME } from '../../content/home';
import { initRouter, useRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import HomePage from './HomePage';

// KAN-140 (S3.3): data-driven home page; sample figures only in demo builds.
type Result = { data?: unknown; error?: unknown };
const state = vi.hoisted(() => ({
  demo: false,
  gets: {} as Record<string, () => Promise<{ data?: unknown; error?: unknown }>>,
  calls: [] as { path: string; cityId?: string }[],
}));
vi.mock('../../config/demo', () => ({
  loadSiteDemo: async () =>
    state.demo ? { homeStats: [{ value: 3, suffix: '', label: 'شهر فعال' }] } : null,
}));
vi.mock('../../auth/session', () => ({
  siteApi: () => ({
    GET: (path: string, opts?: { params?: { query?: { cityId?: string } } }) => {
      state.calls.push({ path, cityId: opts?.params?.query?.cityId });
      return state.gets[path]();
    },
  }),
}));

const ok = (data: unknown) => async (): Promise<Result> => ({ data });
const restaurant = (id: string, open = true) => ({ id, name: `rest-${id}`, open, etaMin: 20, etaMax: 30 });
let stop: () => void;

beforeEach(() => {
  localStorage.clear();
  state.demo = false;
  state.calls = [];
  state.gets = {
    '/cities': ok([
      { id: 'c1', name: 'شهرضا' },
      { id: 'c2', name: 'نائین' },
    ]),
    '/home': ok({
      sections: [
        { id: 'near', restaurants: ['a', 'b', 'c', 'd', 'e'].map((id) => restaurant(id, id !== 'b')) },
      ],
    }),
    '/support/info': ok({ faqs: [{ q: 'پرسش نمونه؟', a: 'پاسخ نمونه.' }] }),
  };
  window.history.replaceState(null, '', '/');
  stop = initRouter();
});
afterEach(() => {
  cleanup();
  stop();
});

const suggested = () => screen.findByRole('list', { name: HOME.restaurants.title });

describe('HomePage', () => {
  it('renders the sections from the content module', async () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(HOME.hero.title.join(' '));
    for (const section of [HOME.features, HOME.steps, HOME.restaurants, HOME.install, HOME.partners])
      expect(screen.getByRole('region', { name: section.title })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: HOME.faq.title })).toHaveTextContent('پرسش نمونه؟');
  });

  // KAN-184: parity with prototype-site/HomePage.dc.html.
  it('follows the design hero: text, underline squiggle and floating dishes', () => {
    const { container } = render(<HomePage />);
    expect(screen.getByText('یکی را انتخاب کن: همین‌جا سفارش بده، یا اپ را نصب کن.')).toBeInTheDocument();
    const accent = screen.getByText(HOME.hero.title[1]);
    expect(accent.querySelector('svg[aria-hidden="true"] path')).not.toBeNull();
    const dishes = container.querySelectorAll('[data-hero-art] use');
    expect([...dishes].map((u) => u.getAttribute('href'))).toEqual([
      '#dk-kebab',
      '#dk-pizza',
      '#dk-burger',
      '#dk-cafe',
    ]);
  });

  it('sends «راهنمای نصب» to the home install section', () => {
    render(<HomePage />);
    expect(screen.getByRole('link', { name: HOME.app.more })).toHaveAttribute('href', '/#install');
  });

  it('has no dish marquee, as in the design', () => {
    const { container } = render(<HomePage />);
    expect(container.querySelector('[data-marquee]')).toBeNull();
    expect(screen.queryByRole('list', { name: 'غذاهای پرطرفدار' })).toBeNull();
  });

  it('draws the courier route above the three steps', () => {
    render(<HomePage />);
    const how = screen.getByRole('region', { name: HOME.steps.title });
    const route = how.querySelector('[data-route-line]');
    expect(route).toHaveAttribute('aria-hidden', 'true');
    expect(route?.compareDocumentPosition(within(how).getAllByRole('heading', { level: 3 })[0])).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('uses the design text for the partners section', () => {
    render(<HomePage />);
    const partners = screen.getByRole('region', { name: HOME.partners.title });
    expect(partners).toHaveTextContent('درآمد بیشتر برای رستوران و پیک');
  });

  it('suggests four open restaurants and opens one', async () => {
    render(<HomePage />);
    const list = await suggested();
    // Real links to each restaurant (KAN-178), named by the visible title.
    const cards = within(list).getAllByRole('link');
    expect(cards.map((c) => c.textContent)).toEqual(['rest-a', 'rest-c', 'rest-d', 'rest-e']);
    expect(cards[0]).toHaveAttribute('href', '/r/a');
    await userEvent.click(cards[0]);
    expect(useRouter.getState().url).toBe('/r/a');
  });

  it('reloads the suggestions for the chosen city and remembers it', async () => {
    render(<HomePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'نائین' }));
    await suggested();
    expect(state.calls.filter((c) => c.path === '/home').at(-1)?.cityId).toBe('c2');
    expect(localStorage.getItem('dk-site-city')).toBe('c2');
  });

  it('shows loading, then an error with retry for the restaurants only', async () => {
    let fail = true;
    state.gets['/home'] = async () =>
      fail ? { error: { code: 'X', message: 'خطا' } } : { data: { sections: [] } };
    render(<HomePage />);
    const region = screen.getByRole('region', { name: HOME.restaurants.title });
    expect(within(region).getByRole('status')).toBeInTheDocument();
    const retry = await within(region).findByRole('button', { name: /تلاش/ });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    fail = false;
    await userEvent.click(retry);
    expect(await within(region).findByText(HOME.restaurants.emptyTitle)).toBeInTheDocument();
  });

  it('hides the figures without server data in production', async () => {
    render(<HomePage />);
    await suggested();
    expect(screen.queryByRole('list', { name: HOME.statsLabel })).toBeNull();
  });

  it('shows the sample figures in a demo build', async () => {
    state.demo = true;
    render(<HomePage />);
    expect(await screen.findByRole('list', { name: HOME.statsLabel })).toHaveTextContent('شهر فعال');
  });

  it('drops the FAQ when the server has none', async () => {
    state.gets['/support/info'] = ok({});
    render(<HomePage />);
    await suggested();
    expect(screen.queryByRole('region', { name: HOME.faq.title })).toBeNull();
  });

  it('links the partner cards to the application form', () => {
    render(<HomePage />);
    const partners = screen.getByRole('region', { name: HOME.partners.title });
    expect(within(partners).getByRole('link', { name: HOME.partners.cards[0].cta.label })).toHaveAttribute(
      'href',
      '/apply?kind=restaurant',
    );
    expect(within(partners).getByRole('link', { name: HOME.partners.cards[1].cta.label })).toHaveAttribute(
      'href',
      '/apply?kind=courier',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<HomePage />);
    await suggested();
    expect(await axeViolations(container)).toEqual([]);
  });
});
