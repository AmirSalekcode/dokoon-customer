import { render, screen } from '@testing-library/react';
import { installMockFetch } from '@/lib/mockFetch';
import { AdminApp } from './AdminApp';
import { useAdminSession } from './auth/session';
import { adminHandlers, mockCustomers, resetAdminMock } from './mocks/handlers';
import { mockTickets } from './mocks/support';

/**
 * KAN-238 (ROADMAP-ADMIN §2 «HTML»): every text that comes from the server is rendered as text. A payload with a
 * script tag, an onerror image and an RTL override must show as plain characters, create no element and run
 * nothing — on a list (customers) and on a ticket thread.
 */
const PAYLOAD = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>\u202Eevil';
const injected = () => document.querySelectorAll('script:not([src]), img[onerror], img[src="x"], [onerror]');

describe('admin XSS payloads', () => {
  let uninstall: () => void;
  beforeEach(() => {
    resetAdminMock();
    delete (window as unknown as { __xss?: number }).__xss;
    uninstall = installMockFetch(adminHandlers);
    useAdminSession.setState({ status: 'unknown', me: null });
    document.cookie = 'dk_mock_admin=a1; Path=/';
  });
  afterEach(() => {
    uninstall();
    document.cookie = 'dk_mock_admin=; Max-Age=0; Path=/';
  });

  it('a customer list shows the payload as text and creates no element', async () => {
    mockCustomers()[0].name = PAYLOAD;
    history.replaceState(null, '', '/customers');
    render(<AdminApp />);
    expect(await screen.findByText(PAYLOAD, { exact: false })).toBeInTheDocument();
    expect(injected()).toHaveLength(0);
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });

  it('a ticket thread shows the requester name and message as text', async () => {
    const t = mockTickets()[0];
    t.requesterName = PAYLOAD;
    t.messages = [
      {
        id: 'x1',
        author: 'requester',
        authorName: PAYLOAD,
        text: PAYLOAD,
        createdAt: '2026-12-19T10:00:00Z',
      },
    ];
    history.replaceState(null, '', `/ticket?id=${t.id}`);
    render(<AdminApp />);
    const thread = await screen.findByRole('list', { name: 'گفتگو' });
    expect(thread.textContent).toContain(PAYLOAD);
    expect(injected()).toHaveLength(0);
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });
});
