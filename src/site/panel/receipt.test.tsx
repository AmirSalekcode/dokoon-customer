import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Order } from '@/panel/public';
import { Receipt } from '@/panel/public';

// KAN-162: a customer's note is text, never markup — also on the printed receipt.
const order = {
  id: 'o1',
  status: 'new',
  customerName: 'مشتری',
  note: '<script>alert(1)</script><img src=x onerror=alert(2)>',
  items: [{ name: 'چلوکباب', qty: 1, price: 100000 }],
  foodsTotal: 100000,
} as unknown as Order;

describe('receipt', () => {
  it('shows a note with markup as plain text', () => {
    const { container } = render(<Receipt order={order} paper="80mm" restaurant="رستوران" />);
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(container.querySelector('script, img')).toBeNull();
  });
});
