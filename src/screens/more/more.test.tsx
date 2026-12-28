import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { finishAuth, useAuthFlow } from '@/auth/flow';
import { useSession } from '@/auth/session';
import { server } from '@/mocks/node';
import { useNav } from '@/nav/nav';
import type { Route, RouteParams, ScreenId } from '@/nav/types';
import { AboutScreen } from './AboutScreen';
import { ApplyScreen } from './ApplyScreen';
import { InviteScreen } from './InviteScreen';
import { LegalScreen } from './LegalScreen';
import { RateAppScreen } from './RateAppScreen';
import { SocialScreen } from './SocialScreen';
import { SoonScreen } from './SoonScreen';
import { BRAND } from '@/brand';

const nav = () => useNav.getState();
const top = () => nav().stack.at(-1)!;
const open = (screen: ScreenId, params?: RouteParams): Route => {
  nav().push(screen, params);
  return top();
};
const login = () =>
  useSession.getState().setSession({
    accessToken: 'a',
    refreshToken: 'r',
    user: { id: 'u1', phone: '09131234567', name: 'امیر' },
  });

beforeEach(() => {
  useSession.getState().clear();
  nav().resetTo('home');
});

describe('<InviteScreen /> — spec §6 invite', () => {
  it('guest is asked to log in', async () => {
    render(<InviteScreen route={open('invite')} />);
    await userEvent.click(screen.getByRole('button', { name: 'ورود یا ثبت‌نام' }));
    expect(top().screen).toBe('login');
  });

  it('shows the code; copy and share', async () => {
    login();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    render(<InviteScreen route={open('invite')} />);
    expect(await screen.findByText('DOKOON-AMIR')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'کپی کد دعوت' }));
    expect(writeText).toHaveBeenCalledWith('DOKOON-AMIR');
    expect(screen.getByRole('button', { name: 'کپی شد' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ارسال برای دوستان' }));
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: `https://${BRAND.domain}/i/DOKOON-AMIR` }),
    );
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
});

describe('<SocialScreen /> — spec §6 social', () => {
  it('lists channels; «دنبال کردن» opens the link outside the app', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<SocialScreen route={open('social')} />);
    await userEvent.click(await screen.findByRole('button', { name: 'دنبال کردن تلگرام' }));
    expect(openSpy).toHaveBeenCalledWith('https://t.me/dokoon_app', '_blank', 'noopener,noreferrer');
    openSpy.mockRestore();
  });
});

describe('<RateAppScreen /> — spec §6 rateapp (D-228)', () => {
  it('stars alone: thanks, no account and no request', async () => {
    let calls = 0;
    server.use(
      http.post('*/v1/support/tickets', () => {
        calls++;
        return new HttpResponse(null, { status: 201 });
      }),
    );
    render(<RateAppScreen route={open('rateapp')} />);
    const send = screen.getByRole('button', { name: 'ثبت امتیاز' });
    expect(send).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: '۵ ستاره' }));
    await userEvent.click(send);
    expect(await screen.findByRole('heading', { name: 'ممنون از امتیاز شما' })).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('free text becomes a ticket with reason «سایر», stars included', async () => {
    login();
    let body: { reasonCode?: string; text?: string; orderId?: unknown } = {};
    server.use(
      http.post('*/v1/support/tickets', async ({ request }) => {
        body = (await request.json()) as typeof body;
        return HttpResponse.json({ id: 'tk-new', number: '5100' }, { status: 201 });
      }),
    );
    render(<RateAppScreen route={open('rateapp')} />);
    await userEvent.click(screen.getByRole('radio', { name: '۴ ستاره' }));
    await userEvent.type(screen.getByLabelText('نظر یا پیشنهاد شما (اختیاری)'), 'عالیه');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت امتیاز' }));
    expect(await screen.findByRole('heading', { name: 'ممنون از امتیاز شما' })).toBeInTheDocument();
    expect(body.reasonCode).toBe('other');
    expect(body.text).toContain('امتیاز به اپ: ۴ از ۵');
    expect(body.text).toContain('عالیه');
    expect(body.orderId).toBeNull();
  });

  it('a guest with text goes to login and comes back to the same screen with the draft', async () => {
    useSession.getState().clear();
    nav().push('rateapp');
    render(<RateAppScreen route={nav().stack.at(-1)!} />);
    await userEvent.click(screen.getByRole('radio', { name: '۳ ستاره' }));
    await userEvent.type(screen.getByLabelText('نظر یا پیشنهاد شما (اختیاری)'), 'پیشنهاد دارم');
    await userEvent.click(screen.getByRole('button', { name: 'ثبت امتیاز' }));
    expect(top().screen).toBe('login');
    expect(useAuthFlow.getState().intent).toEqual({
      screen: 'rateapp',
      params: { stars: '3', text: 'پیشنهاد دارم' },
    });
    finishAuth();
    expect(top()).toMatchObject({ screen: 'rateapp', params: { stars: '3', text: 'پیشنهاد دارم' } });
    expect(nav().stack.filter((r) => r.screen === 'rateapp')).toHaveLength(1);
  });
});

describe('<AboutScreen /> + <LegalScreen /> — spec §6 about / legal', () => {
  it('about text, version, links to terms / privacy / social / rateapp', async () => {
    render(<AboutScreen route={open('about')} />);
    expect(await screen.findByText(/سفارش آنلاین غذا از رستوران‌ها/)).toBeInTheDocument();
    expect(screen.getByText(/نسخه‌ی ۱٫۰٫۰/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^قوانین و مقررات/ }));
    expect(top()).toMatchObject({ screen: 'legal', params: { kind: 'terms' } });
    nav().back();
    await userEvent.click(screen.getByRole('button', { name: /^حریم خصوصی/ }));
    expect(top()).toMatchObject({ screen: 'legal', params: { kind: 'privacy' } });
  });

  it('legal text is split into expandable sections and marked as a draft', async () => {
    render(<LegalScreen route={open('legal', { kind: 'privacy' })} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'حریم خصوصی' })).toBeInTheDocument();
    expect(await screen.findByText(/متن پیش‌نویس/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { expanded: false }).map((b) => b.textContent)).toEqual([
      'اطلاعاتی که جمع می‌کنیم',
      'نحوه‌ی استفاده',
      'اشتراک‌گذاری',
    ]);
    expect(screen.getByText(/متن پیش‌نویس/)).toBeInTheDocument();
  });
});

describe('<ApplyScreen /> — spec §6 apply', () => {
  it('restaurant: all fields + valid mobile → POST /partner-requests → success → back', async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.post('*/v1/partner-requests', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return new HttpResponse(null, { status: 201 });
      }),
    );
    render(<ApplyScreen route={open('apply', { kind: 'restaurant' })} />);
    expect(screen.getByRole('heading', { level: 1, name: 'ثبت‌نام رستوران' })).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'ثبت درخواست' });
    await userEvent.type(screen.getByLabelText('نام رستوران'), 'کافه نارنج');
    await userEvent.type(screen.getByLabelText('نام مالک'), 'سارا احمدی');
    await userEvent.type(screen.getByLabelText('شماره‌ی تماس'), '0912');
    await userEvent.type(screen.getByLabelText('آدرس رستوران'), 'شهرضا، خیابان امام');
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText('شماره‌ی تماس'), '۱۲۳۴۵۶۷');
    await userEvent.click(send);
    expect(await screen.findByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeInTheDocument();
    expect(body).toEqual({
      kind: 'restaurant',
      name: 'سارا احمدی',
      phone: '09121234567',
      cityId: 'shahreza',
      extra: { business: 'کافه نارنج', address: 'شهرضا، خیابان امام' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'بازگشت' }));
    expect(top().screen).toBe('home');
  });

  it('uses the contract limits (KAN-173): too-short text keeps «ثبت درخواست» off; inputs stop at the max', async () => {
    render(<ApplyScreen route={open('apply', { kind: 'restaurant' })} />);
    const send = screen.getByRole('button', { name: 'ثبت درخواست' });
    await userEvent.type(screen.getByLabelText('نام رستوران'), 'ک');
    await userEvent.type(screen.getByLabelText('نام مالک'), 'سارا احمدی');
    await userEvent.type(screen.getByLabelText('شماره‌ی تماس'), '09121234567');
    await userEvent.type(screen.getByLabelText('آدرس رستوران'), 'شهرضا، خیابان امام');
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText('نام رستوران'), 'افه');
    expect(send).toBeEnabled();
    expect(screen.getByLabelText('نام مالک')).toHaveAttribute('maxLength', '60');
    expect(screen.getByLabelText('نام رستوران')).toHaveAttribute('maxLength', '60');
    expect(screen.getByLabelText('آدرس رستوران')).toHaveAttribute('maxLength', '300');
  });

  it('courier form has its own fields', () => {
    render(<ApplyScreen route={open('apply', { kind: 'courier' })} />);
    expect(screen.getByRole('heading', { level: 1, name: 'همکاری با پیک' })).toBeInTheDocument();
    expect(screen.getByLabelText('نوع وسیله‌ی نقلیه')).toBeInTheDocument();
    expect(screen.getByLabelText('محدوده‌ی فعالیت')).toBeInTheDocument();
  });
});

describe('<SoonScreen /> — spec §6 soon', () => {
  it('shows the coming-soon message; «بازگشت» returns to the previous screen', async () => {
    nav().push('account');
    render(<SoonScreen route={open('soon', { title: 'کیف پول' })} />);
    expect(screen.getByRole('heading', { name: 'کیف پول' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: `به‌زودی در ${BRAND.name}` })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'بازگشت' }).at(-1)!);
    expect(top().screen).toBe('account');
  });
});
