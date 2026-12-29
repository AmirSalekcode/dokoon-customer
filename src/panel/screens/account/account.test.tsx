import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/mocks/node';
import { useToast } from '@/ui/toast';
import { db } from '../../mocks/db';
import { panelHandlers, resetPanelMockDb } from '../../mocks/handlers';
import { usePanelNav } from '../../nav/nav';
import { PanelShell } from '../../shell/PanelShell';
import { useHours } from '../../state/hours';
import { useOrders } from '../../state/orders';
import { useRestaurant } from '../../state/restaurant';
import { useSettings } from '../../state/settings';
import { signedIn, signedOut } from '../../test/session';
import { BRAND } from '@/brand';

// KAN-69: account tab, weekly hours, delivery & payment settings.
beforeEach(() => {
  server.use(...panelHandlers);
  resetPanelMockDb();
  localStorage.clear();
  useToast.setState({ toasts: [] });
  useRestaurant.setState({ profile: null, status: 'idle', switching: false });
  useOrders.getState().reset();
  useHours.getState().reset();
  useSettings.getState().reset();
  usePanelNav.getState().resetTo('login');
});
afterEach(() => signedOut());

const route = () => usePanelNav.getState().stack.at(-1)!;
const toastText = () => useToast.getState().toasts[0]?.text;

async function openAccount() {
  signedIn();
  render(<PanelShell />);
  await screen.findByRole('heading', { level: 1, name: 'کبابی سنتی زاگرس' });
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'حساب' }));
  await screen.findByRole('heading', { level: 2, name: 'کبابی سنتی زاگرس' });
  return user;
}

describe('account tab', () => {
  it('restaurant card, rows, dark mode, version and sign-out confirmation', async () => {
    const user = await openAccount();
    expect(screen.getByText(/مهدی رضایی/)).toHaveTextContent('۰۹۱۳•••۴۵۶۷');
    for (const t of ['ساعت کاری', 'تنظیمات تحویل و پرداخت', 'صدا و هشدار', 'راهنما و پشتیبانی'])
      expect(screen.getByRole('button', { name: new RegExp(t) })).toBeInTheDocument();
    expect(screen.getByText(/^نسخه‌ی /)).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'حالت تیره' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'خروج از حساب' }));
    expect(screen.getByRole('alertdialog', { name: 'از حساب خارج می‌شوید؟' })).toBeInTheDocument();
  });
});

describe('hours', () => {
  it('opens Friday until 01:30, saves, and returns to the account', async () => {
    const user = await openAccount();
    await user.click(screen.getByRole('button', { name: /ساعت کاری/ }));
    await screen.findByRole('switch', { name: 'باز بودن در جمعه' });
    const save = screen.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: 'باز بودن در جمعه' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'ساعت پایان جمعه' }), '01:30');
    await user.click(save);
    await waitFor(() => expect(route().screen).toBe('account'));
    expect(db.hours.find((d) => d.day === 6)).toMatchObject({ on: true, from: '12:00', to: '01:30' });
    expect(toastText()).toBe('ساعت کاری ذخیره شد');
  });

  it('a closing time before the opening time blocks saving with an error', async () => {
    const user = await openAccount();
    await user.click(screen.getByRole('button', { name: /ساعت کاری/ }));
    const to = await screen.findByRole('combobox', { name: 'ساعت پایان شنبه' });
    await user.selectOptions(to, '10:00');
    expect(screen.getByRole('alert')).toHaveTextContent('ساعت پایان باید بعد از ساعت شروع باشد');
    expect(screen.getByRole('button', { name: 'ذخیره‌ی ساعت کاری' })).toBeDisabled();
    // Back discards the edit.
    await user.click(screen.getByRole('button', { name: 'بازگشت' }));
    expect(route().screen).toBe('account');
    expect(db.hours.find((d) => d.day === 0)?.to).not.toBe('10:00');
  });
});

describe('delivery & payment', () => {
  it('toggles cash/extras, keeps max ≥ min, saves', async () => {
    const user = await openAccount();
    await user.click(screen.getByRole('button', { name: /تنظیمات تحویل و پرداخت/ }));
    await screen.findByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' });
    await user.click(screen.getByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' }));
    await user.click(screen.getByRole('switch', { name: 'افزودنی و گزینه‌ها' }));
    // min 30 → 50 pushes max 45 → 50.
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'افزایش حداقل زمان' }));
    expect(within(screen.getByText('حداقل زمان').parentElement!).getByText('۵۰ دقیقه')).toBeInTheDocument();
    expect(within(screen.getByText('حداکثر زمان').parentElement!).getByText('۵۰ دقیقه')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' }));
    await waitFor(() => expect(route().screen).toBe('account'));
    expect(db.settings).toMatchObject({ allowCash: false, allowExtras: false, etaMin: 50, etaMax: 50 });
  });

  it('the minimum stops at 5', async () => {
    const user = await openAccount();
    await user.click(screen.getByRole('button', { name: /تنظیمات تحویل و پرداخت/ }));
    const down = await screen.findByRole('button', { name: 'کاهش حداقل زمان' });
    for (let i = 0; i < 6; i++) await user.click(down);
    expect(down).toBeDisabled();
    expect(within(screen.getByText('حداقل زمان').parentElement!).getByText('۵ دقیقه')).toBeInTheDocument();
  });
});

// KAN-261: «روش ارسال» (own courier / Dokoon courier), D-207, D-214.
describe('delivery method', () => {
  async function openDelivery() {
    const user = await openAccount();
    await user.click(screen.getByRole('button', { name: /تنظیمات تحویل و پرداخت/ }));
    await screen.findByRole('radiogroup', { name: 'روش ارسال' });
    return user;
  }
  const card = (name: string) => screen.getByRole('radio', { name: new RegExp(name) });
  const save = () => screen.getByRole('button', { name: 'ذخیره‌ی تنظیمات' });

  it('two cards; Dokoon courier selected; fee and radius only for the own courier', async () => {
    const user = await openDelivery();
    expect(card(`پیک ${BRAND.name}`)).toHaveAttribute('aria-checked', 'true');
    expect(card('پیک رستوران')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(`پیک ${BRAND.name} سفارش را از رستوران تحویل می‌گیرد.`)).toBeInTheDocument();
    expect(screen.queryByLabelText('هزینه‌ی ارسال')).toBeNull();
    expect(screen.getByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' })).toHaveAccessibleDescription(
      new RegExp(`پیک ${BRAND.name}`),
    );
    await user.click(card('پیک رستوران'));
    expect(screen.getByLabelText('هزینه‌ی ارسال')).toBeInTheDocument();
    expect(screen.getByLabelText('شعاع ارسال')).toBeInTheDocument();
    expect(screen.getByText('حداکثر ۱۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(screen.getByText('حداکثر ۱۰ کیلومتر از محل رستوران')).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' })).toHaveAccessibleDescription(
      /پیک خودتان/,
    );
  });

  it('own courier: limits checked, confirm before save, saved for new orders', async () => {
    const user = await openDelivery();
    await user.click(card('پیک رستوران'));
    await user.type(screen.getByLabelText('هزینه‌ی ارسال'), '۲۰۰۰۰۰');
    expect(screen.getByRole('alert')).toHaveTextContent('حداکثر ۱۰۰٬۰۰۰ تومان');
    await user.clear(screen.getByLabelText('هزینه‌ی ارسال'));
    await user.type(screen.getByLabelText('هزینه‌ی ارسال'), '25000');
    await user.type(screen.getByLabelText('شعاع ارسال'), '4');
    expect(save()).toBeEnabled();
    await user.click(save());
    const dialog = screen.getByRole('alertdialog', { name: 'روش ارسال تغییر کند؟' });
    expect(dialog).toHaveTextContent('این تغییر فقط روی سفارش‌های جدید اعمال می‌شود.');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    await waitFor(() => expect(route().screen).toBe('account'));
    expect(db.settings).toMatchObject({
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 25000,
      ownCourierRadiusKm: 4,
    });
    expect(toastText()).toBe('تنظیمات ذخیره شد');
  });

  it('cancelling the confirmation saves nothing', async () => {
    const user = await openDelivery();
    await user.click(card('پیک رستوران'));
    await user.type(screen.getByLabelText('هزینه‌ی ارسال'), '25000');
    await user.type(screen.getByLabelText('شعاع ارسال'), '4');
    await user.click(save());
    await user.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(route().screen).toBe('delivery');
    expect(db.settings.deliveryProvider).toBe('LOGHMECHI');
  });

  it('back to the Dokoon courier clears fee and radius', async () => {
    db.settings = {
      ...db.settings,
      deliveryProvider: 'RESTAURANT',
      ownCourierFee: 30000,
      ownCourierRadiusKm: 5,
    };
    const user = await openDelivery();
    expect(screen.getByLabelText('هزینه‌ی ارسال')).toHaveValue('۳۰۰۰۰');
    await user.click(card(`پیک ${BRAND.name}`));
    await user.click(save());
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ذخیره' }));
    await waitFor(() => expect(route().screen).toBe('account'));
    expect(db.settings).toMatchObject({
      deliveryProvider: 'LOGHMECHI',
      ownCourierFee: null,
      ownCourierRadiusKm: null,
    });
  });

  it('a cash or prep change asks nothing', async () => {
    const user = await openDelivery();
    await user.click(screen.getByRole('switch', { name: 'پرداخت نقدی هنگام تحویل' }));
    await user.click(save());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(route().screen).toBe('account'));
  });

  it('server field errors are shown inline', async () => {
    server.use(
      http.put('*/v1/r/settings', () =>
        HttpResponse.json(
          {
            code: 'VALIDATION',
            message: 'تنظیمات ارسال کامل نیست',
            fields: { ownCourierRadiusKm: 'محدوده‌ی ارسال از سقف مجاز بیشتر است' },
          },
          { status: 422 },
        ),
      ),
    );
    const user = await openDelivery();
    await user.click(card('پیک رستوران'));
    await user.type(screen.getByLabelText('هزینه‌ی ارسال'), '25000');
    await user.type(screen.getByLabelText('شعاع ارسال'), '4');
    await user.click(save());
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ذخیره' }));
    expect(await screen.findByText('محدوده‌ی ارسال از سقف مجاز بیشتر است')).toBeInTheDocument();
    expect(screen.getByText('تنظیمات ارسال کامل نیست')).toBeInTheDocument();
    expect(route().screen).toBe('delivery');
  });

  it('no method yet: a prompt in the orders tab and in the settings', async () => {
    db.settings = { ...db.settings, deliveryProvider: null };
    signedIn();
    render(<PanelShell />);
    const prompt = await screen.findByRole('status', { name: 'روش ارسال را انتخاب کنید' });
    expect(prompt).toHaveTextContent(/فقط مراجعهٔ حضوری/);
    const user = userEvent.setup();
    await user.click(within(prompt).getByRole('button', { name: 'انتخاب روش ارسال' }));
    await waitFor(() => expect(route().screen).toBe('delivery'));
    await screen.findByRole('radiogroup', { name: 'روش ارسال' });
    expect(screen.getAllByText(/روش ارسال را انتخاب کنید/).length).toBeGreaterThan(0);
    expect(card('پیک رستوران')).toHaveAttribute('aria-checked', 'false');
    expect(card(`پیک ${BRAND.name}`)).toHaveAttribute('aria-checked', 'false');
    await user.click(card(`پیک ${BRAND.name}`));
    await user.click(save());
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'ذخیره' }));
    await waitFor(() => expect(db.settings.deliveryProvider).toBe('LOGHMECHI'));
  });
});
