import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SITE_CONSENT_KEY, useConsent } from './consent/consent';
import { SiteApp } from './SiteApp';
import { goUrl, useRouter } from './router/router';
import { resetSiteSession, useSiteSession } from './auth/session';
import { BRAND } from '@/brand';

// KAN-126: the empty public-site shell (pages arrive in later site epics).
describe('SiteApp', () => {
  beforeEach(() => {
    useConsent.getState().choose('necessary');
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('renders the site shell marked as the site app', () => {
    const { container } = render(<SiteApp />);
    expect(container.firstElementChild).toHaveAttribute('data-app', 'site');
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});

// KAN-177 → KAN-183 (D-189): the cookie banner is shown on the public pages until a choice is made.
describe('cookie notice', () => {
  const notice = () => screen.queryByRole('dialog', { name: 'درباره‌ی کوکی‌ها' });

  beforeEach(() => useConsent.getState().reset());
  afterEach(() => {
    cleanup();
    localStorage.clear();
    resetSiteSession();
  });

  it('is shown on a first visit, links to the cookie policy and stays closed after a choice', async () => {
    window.history.replaceState(null, '', '/');
    render(<SiteApp />);
    expect(notice()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'توضیح بیشتر' })).toHaveAttribute('href', '/cookies');
    await userEvent.click(screen.getByRole('button', { name: 'فقط ضروری' }));
    expect(notice()).toBeNull();
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBe('necessary');
    cleanup();
    render(<SiteApp />);
    expect(notice()).toBeNull();
  });

  it('is not shown inside the restaurant panel', () => {
    useSiteSession.setState({ owner: 'in' });
    window.history.replaceState(null, '', '/panel/menu');
    render(<SiteApp />);
    expect(useRouter.getState().match?.name).toMatch(/^panel/);
    expect(notice()).toBeNull();
  });
});

// KAN-179: the shell writes each page's title and robots rule as the route changes.
describe('page meta', () => {
  afterEach(() => {
    cleanup();
    resetSiteSession();
  });

  it('names the page and keeps private pages out of search engines', () => {
    useConsent.getState().choose('necessary');
    window.history.replaceState(null, '', '/about');
    render(<SiteApp />);
    expect(document.title).toBe(`درباره‌ی ما | ${BRAND.name}`);
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
    act(() => goUrl('/cart'));
    expect(document.title).toBe(`سبد خرید | ${BRAND.name}`);
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });
});
