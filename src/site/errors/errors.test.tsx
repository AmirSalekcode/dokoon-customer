import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, kindForStatus } from '@/api/errors';
import { server } from '@/mocks/node';
import { createSiteApi } from '../api/client';
import { AsyncView } from '../components/AsyncView/AsyncView';
import { OfflineBanner } from '../components/OfflineBanner/OfflineBanner';
import { useSiteQuery } from '../lib/useSiteQuery';
import { initRouter, setAccessCheck } from '../router/router';
import { SiteErrorBoundary } from './SiteErrorBoundary';
import { SiteErrorPage } from './SiteErrorPage';

// KAN-136: every failure ends on the right page, with generic Persian text only.
const here = () => window.location.pathname + window.location.search;
const setOnline = (online: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: online });
  act(() => void window.dispatchEvent(new Event(online ? 'online' : 'offline')));
};

beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  window.history.replaceState(null, '', '/restaurants');
  initRouter();
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
});

it('a page whose code did not load: the offline page, and another page starts fresh', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const Broken = () => {
    throw new TypeError('Failed to fetch dynamically imported module: http://x/a.js');
  };
  const { rerender } = render(
    <SiteErrorBoundary page="restaurants">
      <Broken />
    </SiteErrorBoundary>,
  );
  expect(screen.getByRole('heading', { name: 'اینترنت متصل نیست' })).toBeInTheDocument();
  rerender(
    <SiteErrorBoundary page="home">
      <p>خانه</p>
    </SiteErrorBoundary>,
  );
  expect(screen.getByText('خانه')).toBeInTheDocument();
  log.mockRestore();
});

describe('status → page', () => {
  it.each([
    [0, 'offline'],
    [401, 'e401'],
    [403, 'e403'],
    [404, 'e404'],
    [500, 'e500'],
    [502, 'e500'],
    [503, 'e503'],
    [504, 'e504'],
    [400, null],
    [429, null],
  ])('%s → %s', (status, kind) => {
    expect(kindForStatus(status)).toBe(kind);
  });

  it.each([
    ['e403', '۴۰۳'],
    ['e404', '۴۰۴'],
    ['e500', '۵۰۰'],
    ['e503', '۵۰۳'],
    ['e504', '۵۰۴'],
  ] as const)('%s shows its code', (kind, code) => {
    render(<SiteErrorPage kind={kind} />);
    expect(screen.getByRole('alert')).toHaveTextContent(code);
  });

  it('403 leads home and to support', async () => {
    render(<SiteErrorPage kind="e403" />);
    await userEvent.click(screen.getByRole('button', { name: 'تماس با پشتیبانی' }));
    expect(here()).toBe('/support');
    await userEvent.click(screen.getByRole('button', { name: 'بازگشت به خانه' }));
    expect(here()).toBe('/');
  });
});

function List({ retries = 0 }: { retries?: number }) {
  const state = useSiteQuery(async () => {
    const { data } = await createSiteApi({ retries }).GET('/restaurants');
    return data!.items ?? [];
  }, []);
  return (
    <AsyncView state={state} isEmpty={(l) => l.length === 0} empty={{ title: 'رستورانی نیست' }}>
      {(items) => <p>{items.length} items</p>}
    </AsyncView>
  );
}
const answer = (status: number, body: Record<string, unknown> = {}) =>
  server.use(http.get('*/v1/restaurants', () => HttpResponse.json(body, { status })));

describe('AsyncView', () => {
  it('shows loading, then the data', async () => {
    render(<List />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(await screen.findByText(/items/)).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    answer(200, { items: [] });
    render(<List />);
    expect(await screen.findByText('رستورانی نیست')).toBeInTheDocument();
  });

  it('never shows the server error text', async () => {
    answer(500, { code: 'DB', message: 'SQLSTATE[42P01]: relation "orders" does not exist' });
    const { container } = render(<List />);
    expect(await screen.findByText('مشکلی در سرور پیش آمده')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/SQLSTATE|relation/);
  });

  it('keeps a business error inline, generic, with retry', async () => {
    answer(400, { code: 'X', message: 'internal detail' });
    const { container } = render(<List />);
    expect(await screen.findByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument();
    expect(container.textContent).not.toContain('internal detail');
  });

  it('retry reads the data again', async () => {
    answer(500);
    render(<List />);
    const retry = await screen.findByRole('button', { name: 'تلاش دوباره' });
    server.resetHandlers();
    await userEvent.click(retry);
    expect(await screen.findByText(/items/)).toBeInTheDocument();
  });

  it('401 goes to login, keeping the page to come back to', async () => {
    answer(401);
    render(<List />);
    await waitFor(() => expect(here()).toBe('/login?after=%2Frestaurants'));
  });

  it('offline shows the offline page and reads again when back online', async () => {
    setOnline(false);
    render(<List />);
    expect(await screen.findByText('اینترنت متصل نیست')).toBeInTheDocument();
    setOnline(true);
    expect(await screen.findByText(/items/)).toBeInTheDocument();
  });

  it('a rejected value that is not an API error is a plain inline error', () => {
    render(
      <AsyncView
        state={{ status: 'error', error: new Error('boom'), reload: () => {} }}
        empty={{ title: '' }}
      >
        {() => null}
      </AsyncView>,
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('boom');
    expect(new ApiError({ status: 500, kind: 'e500' }).isFullPage).toBe(true);
  });
});

describe('OfflineBanner', () => {
  it('appears while the browser is offline only', () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).toBeNull();
    setOnline(false);
    expect(screen.getByRole('status')).toHaveTextContent('اینترنت متصل نیست');
    setOnline(true);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
