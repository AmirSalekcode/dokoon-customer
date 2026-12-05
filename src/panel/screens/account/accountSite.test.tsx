import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { panelHandlers, resetPanelMockDb } from '../../mocks/handlers';
import { usePanelNav } from '../../nav/nav';
import { useRestaurant } from '../../state/restaurant';
import { signedIn, signedOut } from '../../test/session';
import { AccountScreen } from './AccountScreen';
import { InfoScreen } from './InfoScreen';

// KAN-166: the site's account page has no dark-mode switch (the site is light only); Sheba stays masked.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  usePanelNav.getState().resetTo('account');
  signedIn();
});
afterEach(() => signedOut());

const route = () => usePanelNav.getState().stack.at(-1)!;
/** A full Iranian Sheba: IR + 24 digits, with or without spaces. */
const FULL_SHEBA = /IR\s?(\d\s?){24}/;

describe('account page on the site', () => {
  it('has no dark-mode switch when the site turns it off; the app keeps it', async () => {
    const { unmount } = render(<AccountScreen route={route()} themeSwitch={false} />);
    await screen.findByRole('button', { name: 'خروج از حساب' });
    expect(screen.queryByRole('switch', { name: /حالت تیره/ })).toBeNull();
    unmount();
    render(<AccountScreen route={route()} />);
    expect(await screen.findByRole('switch', { name: /حالت تیره/ })).toBeInTheDocument();
  });
});

describe('Sheba display', () => {
  it('shows only the masked Sheba from the server, never a full one', async () => {
    await useRestaurant.getState().load();
    usePanelNav.getState().push('info');
    const { container } = render(<InfoScreen route={route()} />);
    expect(await screen.findByText(/\*\*\*\*/)).toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(FULL_SHEBA);
  });
});
