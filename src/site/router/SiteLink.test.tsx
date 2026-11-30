import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter, setAccessCheck } from './router';
import { SiteLink } from './SiteLink';

// KAN-134: links are real anchors (shareable, open in a new tab) handled in-app.
beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  window.history.replaceState(null, '', '/');
  initRouter();
});

describe('SiteLink', () => {
  it('has a real href and navigates without a page load', async () => {
    render(
      <SiteLink to="restaurant" params={{ id: '7' }}>
        منو
      </SiteLink>,
    );
    const link = screen.getByRole('link', { name: 'منو' });
    expect(link).toHaveAttribute('href', '/r/7');
    await userEvent.click(link);
    expect(window.location.pathname).toBe('/r/7');
  });

  it('leaves modified clicks to the browser', () => {
    render(<SiteLink to="cart">سبد</SiteLink>);
    const link = screen.getByRole('link');
    // fireEvent returns false when the handler called preventDefault.
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(link, { button: 1 })).toBe(true);
    expect(window.location.pathname).toBe('/');
  });
});
