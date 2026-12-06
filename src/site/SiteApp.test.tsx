import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SITE_CONSENT_KEY } from './components/CookieBanner/CookieBanner';
import { SiteApp } from './SiteApp';
import { goUrl, useRouter } from './router/router';
import { resetSiteSession, useSiteSession } from './auth/session';

// KAN-126: the empty public-site shell (pages arrive in later site epics).
describe('SiteApp', () => {
  beforeEach(() => {
    localStorage.setItem(SITE_CONSENT_KEY, '1');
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

// KAN-177 (D-160): the cookie notice is shown on the public pages until it is closed once.
describe('cookie notice', () => {
  const notice = () => screen.queryByRole('dialog', { name: 'درباره‌ی کوکی‌ها' });

  beforeEach(() => localStorage.removeItem(SITE_CONSENT_KEY));
  afterEach(() => {
    cleanup();
    localStorage.clear();
    resetSiteSession();
  });

  it('is shown on a first visit, links to the privacy page and stays closed after «متوجه شدم»', async () => {
    window.history.replaceState(null, '', '/');
    render(<SiteApp />);
    expect(notice()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'توضیح بیشتر' })).toHaveAttribute('href', '/privacy');
    await userEvent.click(screen.getByRole('button', { name: 'متوجه شدم' }));
    expect(notice()).toBeNull();
    expect(localStorage.getItem(SITE_CONSENT_KEY)).toBe('1');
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
    localStorage.setItem(SITE_CONSENT_KEY, '1');
    window.history.replaceState(null, '', '/about');
    render(<SiteApp />);
    expect(document.title).toBe('درباره‌ی ما | دکون');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
    act(() => goUrl('/cart'));
    expect(document.title).toBe('سبد خرید | دکون');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });
});
