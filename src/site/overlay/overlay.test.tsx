import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sheet } from '@/components/base/Sheet';
import { go, initRouter, setAccessCheck } from '../router/router';
import { axeViolations } from '../test/axe';
import { SiteConfirm } from './SiteConfirm';
import { useOverlay } from './useOverlay';

// KAN-137: one overlay at a time, kept in the URL; back, Esc and scrim close it, focus returns.
const here = () => window.location.pathname + window.location.search;
const popped = () =>
  new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }));

function Page() {
  const { overlay, open, close } = useOverlay();
  return (
    <>
      <button type="button" onClick={() => open('filter')}>
        فیلتر
      </button>
      <button type="button" onClick={() => open('food', '12')}>
        غذا
      </button>
      <button type="button" onClick={() => open('confirm')}>
        تأیید
      </button>
      {overlay?.kind === 'filter' ? (
        <Sheet label="فیلتر" onClose={close}>
          <button type="button">اعمال</button>
        </Sheet>
      ) : null}
      {overlay?.kind === 'food' ? (
        <Sheet label={`غذا ${overlay.value}`} onClose={close}>
          <button type="button">افزودن</button>
        </Sheet>
      ) : null}
      {overlay?.kind === 'confirm' ? (
        <SiteConfirm title="سبد خالی شود؟" confirmLabel="بله" onConfirm={close} onCancel={close} />
      ) : null}
    </>
  );
}

let stop: (() => void) | undefined;
function start(url = '/restaurants') {
  window.history.replaceState(null, '', url);
  stop?.();
  stop = initRouter();
}
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  window.scrollTo = vi.fn();
  setAccessCheck(() => true);
  start();
});

describe('useOverlay', () => {
  it('only ever shows one overlay', async () => {
    render(<Page />);
    await click('فیلتر');
    expect(here()).toBe('/restaurants?filter=1');
    await click('غذا');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'غذا 12' })).toBeInTheDocument();
    expect(here()).toBe('/restaurants?food=12');
  });

  it('browser back closes the overlay and keeps the page', async () => {
    render(<Page />);
    await click('فیلتر');
    await click('غذا');
    const back = popped();
    act(() => window.history.back());
    await back;
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(here()).toBe('/restaurants');
  });

  it('closing keeps the other query values', async () => {
    start('/restaurants?cat=kebab');
    render(<Page />);
    await click('فیلتر');
    expect(here()).toBe('/restaurants?cat=kebab&filter=1');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(here()).toBe('/restaurants?cat=kebab'));
  });

  it('closing an overlay opened by a deep link stays on the page', async () => {
    start('/r/7?food=3');
    render(<Page />);
    await userEvent.keyboard('{Escape}');
    expect(here()).toBe('/r/7');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('still closes with back after a reload', async () => {
    render(<Page />);
    await click('فیلتر');
    stop?.();
    stop = initRouter(); // as a reload would: the history entry keeps its state
    const back = popped();
    await userEvent.keyboard('{Escape}');
    await back;
    await waitFor(() => expect(here()).toBe('/restaurants'));
  });

  it('is gone after moving to another page', async () => {
    render(<Page />);
    await click('فیلتر');
    act(() => go('cart'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Escape closes and focus returns to the opener', async () => {
    render(<Page />);
    await click('فیلتر');
    expect(screen.getByRole('dialog')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'فیلتر' })).toHaveFocus();
  });

  it('a sheet closes on an outside click; a confirmation does not', async () => {
    render(<Page />);
    await click('تأیید');
    fireEvent.click(screen.getByTestId('scrim'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // The scrim must not steal focus, or Escape would stop working.
    expect(fireEvent.mouseDown(screen.getByTestId('scrim'))).toBe(false);
    await click('انصراف');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await click('فیلتر');
    fireEvent.click(screen.getByTestId('scrim'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps Tab inside the dialog', async () => {
    render(<Page />);
    await click('تأیید');
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('alertdialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it.each([
    ['فیلتر', 'dialog'],
    ['تأیید', 'alertdialog'],
  ])('%s: no axe violations, modal with a name', async (opener, role) => {
    render(<Page />);
    await click(opener);
    const dialog = screen.getByRole(role);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName();
    expect(await axeViolations(dialog)).toEqual([]);
  });
});
