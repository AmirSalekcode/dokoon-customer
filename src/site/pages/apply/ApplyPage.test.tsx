import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/node';
import { resetSiteSession } from '../../auth/session';
import { initRouter } from '../../router/router';
import { axeViolations } from '../../test/axe';
import ApplyPage from './ApplyPage';

// KAN-142 (S3.5): POST /partner-requests against the mock API.
const sent: unknown[] = [];
let stop: () => void;
const answer = (status: number, body?: object) =>
  server.use(
    http.post('*/v1/partner-requests', async ({ request }) => {
      sent.push(await request.json());
      return body ? HttpResponse.json(body, { status }) : new HttpResponse(null, { status });
    }),
  );

beforeEach(() => {
  sent.length = 0;
  localStorage.clear();
  window.scrollTo = vi.fn();
  resetSiteSession();
  window.history.replaceState(null, '', '/apply?kind=courier');
  stop = initRouter();
  answer(201);
});
afterEach(() => {
  cleanup();
  stop();
});

const submitButton = () => screen.getByRole('button', { name: 'ثبت درخواست' });

async function fill(phone = '۰۹۱۲۱۲۳۴۵۶۷', name = 'رضا کریمی') {
  await userEvent.type(screen.getByLabelText('نام و نام خانوادگی'), name);
  await userEvent.selectOptions(screen.getByLabelText('نوع وسیله‌ی نقلیه'), 'موتورسیکلت');
  await userEvent.type(screen.getByLabelText('محدوده‌ی فعالیت'), 'مرکز شهر');
  await userEvent.type(screen.getByLabelText('شماره‌ی تماس'), phone);
  await screen.findByRole('option', { name: 'شهرضا' });
}

describe('ApplyPage', () => {
  it('sends a courier application and shows the success message', async () => {
    render(<ApplyPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('همکاری با پیک');
    expect(submitButton()).toBeDisabled();
    await fill();
    await userEvent.click(submitButton());
    expect(await screen.findByRole('heading', { name: 'درخواست شما ثبت شد' })).toHaveFocus();
    expect(sent).toEqual([
      {
        kind: 'courier',
        name: 'رضا کریمی',
        phone: '09121234567',
        cityId: 'shahreza',
        extra: { vehicle: 'موتورسیکلت', area: 'مرکز شهر' },
      },
    ]);
  });

  it('shows the restaurant fields for kind=restaurant', () => {
    window.history.replaceState(null, '', '/apply?kind=restaurant');
    stop();
    stop = initRouter();
    render(<ApplyPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ثبت‌نام رستوران');
    expect(screen.getByLabelText('نام رستوران')).toBeInTheDocument();
  });

  it('puts a Persian message beside an invalid field and sends nothing', async () => {
    render(<ApplyPage />);
    await fill('0812', 'ر');
    await userEvent.click(submitButton());
    expect(screen.getByLabelText('شماره‌ی تماس')).toHaveAccessibleDescription(/درست نیست/);
    expect(screen.getByLabelText('نام و نام خانوادگی')).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toEqual([]);
  });

  it.each([
    [422, 'ثبت درخواست انجام نشد'],
    [429, 'درخواست‌های زیادی ثبت شده'],
    [500, 'ثبت درخواست انجام نشد'],
  ])('shows a general message for a %i answer and keeps the form', async (status, message) => {
    answer(status, { code: 'X', message: 'server internals' });
    render(<ApplyPage />);
    await fill();
    await userEvent.click(submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('server internals')).toBeNull();
    expect(screen.getByLabelText('نام و نام خانوادگی')).toHaveValue('رضا کریمی');
    expect(submitButton()).toBeEnabled();
  });

  it('sends nothing when the honeypot is filled', async () => {
    const { container } = render(<ApplyPage />);
    await fill();
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(trap.tabIndex).toBe(-1);
    await userEvent.type(trap, 'bot', { skipClick: false });
    await userEvent.click(submitButton());
    expect(await screen.findByRole('heading', { name: 'درخواست شما ثبت شد' })).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<ApplyPage />);
    await screen.findByRole('option', { name: 'شهرضا' });
    expect(await axeViolations(container)).toEqual([]);
  });
});
