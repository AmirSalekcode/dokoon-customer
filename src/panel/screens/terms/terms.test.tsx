import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../../mocks/handlers';
import { usePanelNav } from '../../nav/nav';
import { PanelShell } from '../../shell/PanelShell';
import { useOrders } from '../../state/orders';
import { useRestaurant } from '../../state/restaurant';
import { useTerms } from '../../state/terms';
import { signedIn } from '../../test/session';

// KAN-278 (D-250): the partner terms gate and the read-only page.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  localStorage.clear();
  signedIn();
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  useTerms.getState().reset();
  usePanelNav.getState().resetTo('shift');
});

const CHECK = 'قوانین همکاری را خوانده‌ام و می‌پذیرم';

describe('gate', () => {
  it('a restaurant that accepted the current version goes straight on', async () => {
    render(<PanelShell />);
    expect(await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: CHECK })).toBeNull();
  });

  it('shows the terms before any other screen when termsAccepted is false, and unlocks after accepting', async () => {
    db.profile = { ...db.profile, termsAccepted: false, termsVersion: 'v2' };
    const user = userEvent.setup();
    render(<PanelShell />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'قوانین همکاری رستوران‌ها' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'بخش‌های رستوران' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'بازگشت' })).toBeNull();
    expect(await screen.findByText(/^انتخاب و به‌روز نگه‌داشتن روش ارسال \(/)).toBeInTheDocument();
    const go = screen.getByRole('button', { name: 'می‌پذیرم و ادامه' });
    expect(go).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: CHECK }));
    expect(go).toBeEnabled();
    await user.click(go);
    expect(await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: CHECK })).toBeNull();
    expect(db.profile.termsAccepted).toBe(true);
  });

  it('a version that changed meanwhile shows the new text and asks again', async () => {
    db.profile = { ...db.profile, termsAccepted: false, termsVersion: 'v2' };
    const user = userEvent.setup();
    let version = 'v2';
    server.use(
      http.get('*/v1/r/terms', () =>
        HttpResponse.json({ title: 'قوانین همکاری رستوران‌ها', version, body: `متن نسخه ${version}` }),
      ),
      http.post('*/v1/r/terms/accept', () =>
        HttpResponse.json(
          { code: 'TERMS_VERSION_MISMATCH', message: 'نسخه‌ی قوانین تغییر کرده است' },
          { status: 409 },
        ),
      ),
    );
    render(<PanelShell />);
    await screen.findByText('متن نسخه v2');
    await user.click(screen.getByRole('switch', { name: CHECK }));
    version = 'v3';
    await user.click(screen.getByRole('button', { name: 'می‌پذیرم و ادامه' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('نسخه‌ی قوانین تغییر کرده است');
    await screen.findByText('متن نسخه v3');
    expect(screen.getByRole('switch', { name: CHECK })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', { name: 'می‌پذیرم و ادامه' })).toBeDisabled();
  });

  it('a failed load shows a retry, never a made-up text', async () => {
    db.profile = { ...db.profile, termsAccepted: false };
    server.use(
      http.get('*/v1/r/terms', () => HttpResponse.json({ code: 'X', message: 'x' }, { status: 500 })),
    );
    render(<PanelShell />);
    expect(await screen.findByText('متن قوانین دریافت نشد.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'می‌پذیرم و ادامه' })).toBeDisabled();
  });
});

describe('read-only page', () => {
  it('opens from the account menu with back and no accept button', async () => {
    usePanelNav.getState().resetTo('orders');
    const user = userEvent.setup();
    render(<PanelShell />);
    await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
    await user.click(screen.getByRole('button', { name: 'حساب' }));
    await user.click(await screen.findByRole('button', { name: /قوانین همکاری/ }));
    const page = await screen.findByText(/^انتخاب و به‌روز نگه‌داشتن روش ارسال \(/);
    expect(page).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'می‌پذیرم و ادامه' })).toBeNull();
    await user.click(
      within(screen.getByRole('main', { hidden: false })).getByRole('button', { name: 'بازگشت' }),
    );
    await waitFor(() => expect(usePanelNav.getState().stack.at(-1)?.screen).toBe('account'));
  });
});
