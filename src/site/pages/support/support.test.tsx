import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initRouter, setAccessCheck, useRouter } from '../../router/router';
import NewTicketPage from './NewTicketPage';
import TicketPage from './TicketPage';

// KAN-268 (D-212): new ticket and ticket thread on the site; photos through POST /uploads purpose=ticket.
const api = vi.hoisted(() => ({
  posts: [] as { path: string; body: unknown; key?: string }[],
  ticketStatus: 'ok' as 'ok' | 'notfound',
}));
const RULES = { maxCount: 3, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] };
vi.mock('../../auth/session', async (orig) => {
  const real = await orig<typeof import('../../auth/session')>();
  return {
    ...real,
    siteApi: () => ({
      GET: async (path: string) => {
        if (path === '/support/reasons')
          return {
            data: [
              { code: 'cancel_request', label: 'درخواست لغو سفارش', orderRequired: true },
              { code: 'late', label: 'تأخیر', orderRequired: true },
              { code: 'other', label: 'سایر', orderRequired: false },
            ],
          };
        if (path === '/support/info') return { data: { attachments: RULES } };
        if (path === '/orders/{id}') return { data: { id: 'o1', number: '10301' } };
        if (api.ticketStatus === 'notfound')
          return { error: { code: 'NOT_FOUND', message: 'پیدا نشد' }, response: { status: 404 } };
        return {
          data: {
            id: 't1',
            number: '2001',
            status: 'ANSWERED',
            reasonLabel: 'تأخیر',
            messages: [
              { id: 'm1', author: 'me', text: 'سلام', createdAt: '2026-12-18T10:00:00Z', attachments: [] },
              {
                id: 'm2',
                author: 'support',
                text: '<b>پاسخ</b>',
                createdAt: '2026-12-18T11:00:00Z',
                attachments: [{ id: 'a1', url: 'https://img.example/a1.png' }],
              },
            ],
          },
        };
      },
      POST: async (path: string, init: { body: unknown; params?: { header?: Record<string, string> } }) => {
        api.posts.push({ path, body: init.body, key: init.params?.header?.['Idempotency-Key'] });
        if (path === '/uploads') return { data: { id: 'up1' } };
        return { data: { id: 't9', number: '2009', status: 'SUBMITTED', messages: [] } };
      },
    }),
  };
});

let stop: () => void;
const open = (url: string) => {
  window.history.replaceState(null, '', url);
  setAccessCheck(() => true);
  stop = initRouter();
};
beforeEach(() => {
  api.posts = [];
  api.ticketStatus = 'ok';
});
afterEach(() => {
  stop();
  cleanup();
});

describe('new ticket page', () => {
  it('sends reason, text and a photo with the order id; the ticket replaces the page', async () => {
    open('/support/new?order=o1');
    render(<NewTicketPage />);
    expect(await screen.findByText(/سفارش ۱۰۳۰۱/)).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: 'درخواست لغو سفارش' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('radio', { name: 'تأخیر' }));
    fireEvent.change(screen.getByLabelText('پیام'), { target: { value: 'دیر رسید' } });
    fireEvent.change(screen.getByLabelText(/افزودن عکس/), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    await screen.findByRole('button', { name: 'حذف عکس ۱' });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    await waitFor(() => expect(useRouter.getState().url).toBe('/support/tickets/t9'));
    expect(api.posts.map((p) => p.path)).toEqual(['/uploads', '/support/tickets']);
    expect(api.posts[1].body).toEqual({
      reasonCode: 'late',
      text: 'دیر رسید',
      attachmentIds: ['up1'],
      orderId: 'o1',
    });
    expect(api.posts[1].key).toBeTruthy();
  });

  it('cancel request (D-267): sends with the order id and no reason to pick', async () => {
    open('/support/new?order=o1&topic=cancel');
    render(<NewTicketPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'ثبت درخواست لغو' }));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0].body).toEqual({
      reasonCode: 'cancel_request',
      text: 'درخواست لغو این سفارش را دارم.',
      attachmentIds: [],
      orderId: 'o1',
    });
  });

  it('without an order the order-only reasons are not offered and no order id is sent', async () => {
    open('/support/new');
    render(<NewTicketPage />);
    expect(await screen.findByRole('radio', { name: 'سایر' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'تأخیر' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'درخواست لغو سفارش' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'سایر' }));
    fireEvent.change(screen.getByLabelText('پیام'), { target: { value: 'سؤال' } });
    fireEvent.click(screen.getByRole('button', { name: 'ثبت تیکت' }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0].body).toMatchObject({ reasonCode: 'other', orderId: null });
  });
});

describe('ticket page', () => {
  it('shows the thread as text (never HTML) with the support photo, and sends a reply', async () => {
    open('/support/tickets/t1');
    const { container } = render(<TicketPage />);
    expect(await screen.findByText('<b>پاسخ</b>')).toBeInTheDocument();
    expect(screen.queryByText('پاسخ', { selector: 'b' })).toBeNull();
    expect(container.querySelector('img[src="https://img.example/a1.png"]')).not.toBeNull();
    fireEvent.change(screen.getByLabelText('پاسخ شما'), { target: { value: 'ممنون' } });
    fireEvent.click(screen.getByRole('button', { name: 'ارسال پیام' }));
    await waitFor(() =>
      expect(api.posts.at(-1)).toMatchObject({
        path: '/support/tickets/{id}/messages',
        body: { text: 'ممنون', attachmentIds: [] },
      }),
    );
  });
});
