import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SiteApp } from './SiteApp';

// KAN-126: the empty public-site shell (pages arrive in later site epics).
describe('SiteApp', () => {
  it('renders the site shell marked as the site app', () => {
    const { container } = render(<SiteApp />);
    expect(container.firstElementChild).toHaveAttribute('data-app', 'site');
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
