import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupportContactCard } from './SupportContactCard';
import { SupportOrderCard } from './SupportOrderCard';
import { TicketComposer } from './TicketComposer';
import { TicketReasonPicker } from './TicketReasonPicker';
import { TicketRow } from './TicketRow';
import { TicketThread } from './TicketThread';
import { BRAND } from '@/brand';

const HOURS = {
  days: Array.from({ length: 7 }, (_, day) => ({ day, ranges: [{ from: '09:00', to: '23:00' }] })),
  timezone: 'Asia/Tehran',
};
const RULES = { maxCount: 3, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] };
const png = (name = 'a.png', bytes = 10) => new File([new Uint8Array(bytes)], name, { type: 'image/png' });

afterEach(() => vi.useRealTimers());

describe('<SupportContactCard /> (§3.4, D-220)', () => {
  it('mobile: «تماس با پشتیبانی» is a tel: link; hours shown', () => {
    render(<SupportContactCard phone="03153000000" hours={HOURS} isOpenNow nextOpenAt={null} mode="tel" />);
    expect(screen.getByRole('link', { name: /تماس با پشتیبانی/ })).toHaveAttribute('href', 'tel:03153000000');
    expect(screen.getByText('۰۳۱۵۳۰۰۰۰۰۰')).toBeInTheDocument();
    expect(screen.getByText('همه‌روزه')).toBeInTheDocument();
    expect(screen.getByText('۰۹:۰۰ تا ۲۳:۰۰')).toBeInTheDocument();
  });

  it('desktop: the number with a copy button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<SupportContactCard phone="03153000000" hours={HOURS} isOpenNow nextOpenAt={null} mode="copy" />);
    expect(screen.getByText('۰۳۱۵۳۰۰۰۰۰۰')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'کپی شماره‌ی پشتیبانی' }));
    expect(writeText).toHaveBeenCalledWith('03153000000');
    expect(screen.getByRole('button', { name: 'کپی شد' })).toBeInTheDocument();
  });

  it('no phone → no call, a ticket button instead; no hours → no hours row', async () => {
    const onTicket = vi.fn();
    render(
      <SupportContactCard
        phone={null}
        hours={null}
        isOpenNow={null}
        nextOpenAt={null}
        mode="tel"
        onTicket={onTicket}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('ساعت پاسخ‌گویی')).toBeNull();
    expect(screen.getByText(/تماس تلفنی فعلاً در دسترس نیست/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    expect(onTicket).toHaveBeenCalled();
  });

  it('outside hours → next start time + ticket, no call', () => {
    render(
      <SupportContactCard
        phone="03153000000"
        hours={HOURS}
        isOpenNow={false}
        nextOpenAt="2026-12-19T05:30:00.000Z"
        mode="tel"
        onTicket={() => {}}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/خارج از ساعت پاسخ‌گویی/)).toHaveTextContent('شنبه ساعت ۰۹:۰۰');
    expect(screen.getByRole('button', { name: 'ثبت تیکت' })).toBeInTheDocument();
  });
});

describe('<SupportOrderCard /> (§3.1)', () => {
  it('urgent call until the server time, then hidden; «مشکل این سفارش» stays', () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-18T10:00:00Z') });
    const onProblem = vi.fn();
    render(
      <SupportOrderCard
        orderNumber="10254"
        statusText="در حال ارسال"
        phone="03153000000"
        urgentCallUntil="2026-12-18T10:00:30Z"
        isOpenNow
        mode="tel"
        onProblem={onProblem}
      />,
    );
    expect(screen.getByText('سفارش ۱۰۲۵۴')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'تماس فوری' })).toHaveAttribute('href', 'tel:03153000000');
    act(() => vi.advanceTimersByTime(31_000));
    expect(screen.queryByRole('link', { name: 'تماس فوری' })).toBeNull();
    act(() => screen.getByRole('button', { name: 'مشکل این سفارش' }).click());
    expect(onProblem).toHaveBeenCalled();
  });

  it('no phone, or outside hours → no urgent call', () => {
    const { rerender } = render(
      <SupportOrderCard
        orderNumber="1"
        phone={null}
        urgentCallUntil="2999-01-01T00:00:00Z"
        isOpenNow
        mode="tel"
        onProblem={() => {}}
      />,
    );
    expect(screen.queryByRole('link', { name: 'تماس فوری' })).toBeNull();
    rerender(
      <SupportOrderCard
        orderNumber="1"
        phone="0315"
        urgentCallUntil="2999-01-01T00:00:00Z"
        isOpenNow={false}
        mode="tel"
        onProblem={() => {}}
      />,
    );
    expect(screen.queryByRole('link', { name: 'تماس فوری' })).toBeNull();
  });

  it('desktop: urgent number + copy', () => {
    render(
      <SupportOrderCard
        orderNumber="1"
        phone="0315"
        urgentCallUntil="2999-01-01T00:00:00Z"
        isOpenNow={null}
        mode="copy"
        onProblem={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'کپی شماره‌ی تماس فوری' })).toBeInTheDocument();
  });
});

describe('<TicketRow /> and <TicketThread /> (XSS-safe text)', () => {
  it('row: number, reason, status, order and unread', async () => {
    const onOpen = vi.fn();
    render(
      <TicketRow
        ticket={{
          number: '5012',
          reasonLabel: 'غذا کم یا اشتباه بود',
          status: 'ANSWERED',
          orderNumber: '10198',
          lastMessagePreview: 'پاسخ',
          unread: true,
        }}
        onOpen={onOpen}
      />,
    );
    const row = screen.getByRole('button', { name: /تیکت ۵۰۱۲/ });
    expect(row).toHaveTextContent('پاسخ داده شد');
    expect(row).toHaveTextContent('سفارش ۱۰۱۹۸');
    expect(row).toHaveAccessibleName(/پاسخ تازه/);
    await userEvent.click(row);
    expect(onOpen).toHaveBeenCalled();
  });

  it('thread renders text as text and drops unsafe image URLs', () => {
    const { container } = render(
      <TicketThread
        messages={[
          {
            id: 'm1',
            author: 'me',
            text: '<img src=x onerror="alert(1)"><script>alert(1)</script>',
            createdAt: '2026-12-18T10:00:00Z',
            attachments: [
              { id: 'a1', url: 'https://cdn.example/a.jpg' },
              { id: 'a2', url: 'javascript:alert(1)' },
            ],
          },
          { id: 'm2', author: 'support', text: 'سلام', createdAt: '2026-12-18T10:05:00Z', attachments: [] },
        ]}
      />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute('src', 'https://cdn.example/a.jpg');
    const items = screen.getByRole('list', { name: 'پیام‌ها' }).querySelectorAll(':scope > li');
    expect(items[0]).toHaveTextContent('شما');
    expect(items[1]).toHaveTextContent(`پشتیبانی ${BRAND.name}`);
  });
});

describe('<TicketReasonPicker />', () => {
  it('reasons from data as radios', async () => {
    const onChange = vi.fn();
    render(
      <TicketReasonPicker
        reasons={[
          { code: 'late', label: 'سفارش دیر رسید' },
          { code: 'other', label: 'سایر' },
        ]}
        value="other"
        onChange={onChange}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'موضوع' });
    expect(within(group).getByRole('radio', { name: 'سایر' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(within(group).getByRole('radio', { name: 'سفارش دیر رسید' }));
    expect(onChange).toHaveBeenCalledWith('late');
  });
});

describe('<TicketComposer /> (photos, failed send keeps the draft)', () => {
  it('uploads photos within the server rules and sends text + ids', async () => {
    const onUpload = vi.fn(async (f: File) => ({ id: `up-${f.name}` }));
    const onSend = vi.fn(async () => ({ ok: true as const }));
    render(<TicketComposer rules={RULES} onUpload={onUpload} onSend={onSend} submitLabel="ارسال" />);
    const input = screen.getByLabelText(/افزودن عکس/);
    await userEvent.upload(input, png('big.png', RULES.maxBytes + 1));
    expect(screen.getByRole('alert')).toHaveTextContent('حجم هر عکس باید حداکثر ۵ مگابایت باشد');
    await userEvent.upload(input, png('a.png'));
    await userEvent.upload(input, png('b.png'));
    await userEvent.upload(input, png('c.png'));
    expect(await screen.findAllByRole('listitem')).toHaveLength(3);
    // The picker goes away at the server's maxCount.
    expect(screen.queryByLabelText(/افزودن عکس/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'حذف عکس ۲' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await userEvent.type(screen.getByLabelText('پیام'), 'سلام');
    await userEvent.click(screen.getByRole('button', { name: 'ارسال' }));
    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith({ text: 'سلام', attachmentIds: ['up-a.png', 'up-c.png'] }),
    );
    expect(screen.getByLabelText('پیام')).toHaveValue('');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('failed send keeps text and photos and offers «تلاش دوباره»', async () => {
    const onSend = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, message: 'اتصال برقرار نشد' })
      .mockResolvedValueOnce({ ok: true });
    render(
      <TicketComposer
        rules={RULES}
        onUpload={async () => ({ id: 'up1' })}
        onSend={onSend}
        submitLabel="ارسال"
      />,
    );
    await userEvent.upload(screen.getByLabelText(/افزودن عکس/), png());
    await userEvent.type(screen.getByLabelText('پیام'), 'متن من');
    await userEvent.click(screen.getByRole('button', { name: 'ارسال' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('اتصال برقرار نشد');
    expect(screen.getByLabelText('پیام')).toHaveValue('متن من');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
    expect(onSend).toHaveBeenLastCalledWith({ text: 'متن من', attachmentIds: ['up1'] });
  });

  it('maxCount 0 → no photo picker; empty text cannot be sent', () => {
    render(
      <TicketComposer
        rules={{ ...RULES, maxCount: 0 }}
        onUpload={async () => ({ id: 'x' })}
        onSend={async () => ({ ok: true })}
        submitLabel="ارسال"
      />,
    );
    expect(screen.queryByLabelText(/افزودن عکس/)).toBeNull();
    expect(screen.getByRole('button', { name: 'ارسال' })).toBeDisabled();
  });

  it('a failed upload shows the server message and keeps the rest', async () => {
    render(
      <TicketComposer
        rules={RULES}
        onUpload={async () => {
          throw new Error('بارگذاری عکس انجام نشد');
        }}
        onSend={async () => ({ ok: true })}
        submitLabel="ارسال"
      />,
    );
    await userEvent.upload(screen.getByLabelText(/افزودن عکس/), png());
    expect(await screen.findByRole('alert')).toHaveTextContent('بارگذاری عکس انجام نشد');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});
