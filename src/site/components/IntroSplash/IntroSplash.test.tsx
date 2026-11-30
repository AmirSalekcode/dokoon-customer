import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IntroSplash } from './IntroSplash';

// KAN-130: the shared EntrySplash, once per browser session, skippable.
describe('IntroSplash', () => {
  afterEach(() => sessionStorage.clear());
  const splash = () => screen.queryByTestId('entry-splash');

  it('shows once per session', () => {
    render(<IntroSplash />).unmount();
    render(<IntroSplash />);
    expect(splash()).not.toBeInTheDocument();
  });

  it('is skipped by a click', () => {
    render(<IntroSplash />);
    fireEvent.click(splash()!);
    expect(splash()).not.toBeInTheDocument();
  });

  it('is skipped by the Escape key', () => {
    render(<IntroSplash />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(splash()).not.toBeInTheDocument();
  });
});
