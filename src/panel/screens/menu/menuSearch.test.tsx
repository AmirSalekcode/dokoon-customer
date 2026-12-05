import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { panelHandlers, resetPanelMockDb } from '../../mocks/handlers';
import { usePanelNav } from '../../nav/nav';
import { foodMatches, useMenu } from '../../state/menu';
import { signedIn, signedOut } from '../../test/session';
import { MenuScreen } from './MenuScreen';

// KAN-163: the site's menu page adds a name search and a wider grid on desktop (optional props).
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  useMenu.getState().reset();
  usePanelNav.getState().resetTo('menu');
  signedIn();
});
afterEach(() => signedOut());

const route = () => usePanelNav.getState().stack[0];
const rows = () => within(screen.getByRole('list', { name: 'غذاهای منو' })).queryAllByRole('listitem');

describe('foodMatches', () => {
  it('matches part of the name, ignoring Arabic letters, extra spaces and digits form', () => {
    expect(foodMatches({ name: 'چلوکباب کوبیده' }, '')).toBe(true);
    expect(foodMatches({ name: 'چلوکباب کوبیده' }, '  كوبيده ')).toBe(true);
    expect(foodMatches({ name: 'قیمه‌ی نثار' }, 'کباب')).toBe(false);
    expect(foodMatches({ name: 'پیتزا ۲ نفره' }, '2')).toBe(true);
    expect(foodMatches({ name: 'قیمه‌ی نثار' }, 'قیمه ی')).toBe(true);
  });
});

describe('menu search (site)', () => {
  it('filters the dishes by name inside the picked category and shows an empty state', async () => {
    const user = userEvent.setup();
    render(<MenuScreen route={route()} search />);
    await screen.findByRole('list', { name: 'غذاهای منو' });
    expect(rows()).toHaveLength(7);
    const box = screen.getByLabelText('جست‌وجو در غذاهای منو');
    await user.type(box, 'کباب');
    expect(rows()).toHaveLength(3);
    await user.click(screen.getByRole('tab', { name: /چلوخورش/ }));
    expect(screen.getByText('غذایی با این نام پیدا نشد')).toBeInTheDocument();
    await user.clear(box);
    expect(rows()).toHaveLength(2);
  });

  it('the restaurant app keeps its menu without a search box', async () => {
    render(<MenuScreen route={route()} />);
    await screen.findByRole('list', { name: 'غذاهای منو' });
    expect(screen.queryByLabelText('جست‌وجو در غذاهای منو')).toBeNull();
  });

  it('the wide layout marks the list for three columns on desktop', async () => {
    render(<MenuScreen route={route()} wide />);
    const list = await screen.findByRole('list', { name: 'غذاهای منو' });
    expect(list).toHaveAttribute('data-layout', 'wide');
  });
});
