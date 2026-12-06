import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FoodCard } from './FoodCard';
import { OrderCard } from './OrderCard';
import { RestaurantCard } from './RestaurantCard';

/**
 * KAN-178: with `href`, a card is a real link (its title, stretched over the card) instead of a role=button
 * around other buttons — axe nested-interactive and label-content-name-mismatch. Without `href` the card is
 * unchanged (customer app).
 */
const food = { name: 'کباب برگ', desc: 'با برنج', price: 300000, art: 'dk-kebab' };
const order = {
  name: 'کباب‌سرا',
  no: '۱۰۲۵۴',
  date: 'امروز',
  statusLabel: 'تحویل شد',
  items: '۱× کباب',
  total: '۳۰۰٬۰۰۰',
  actionLabel: 'پیگیری',
};

const cases = [
  {
    kind: 'RestaurantCard',
    name: 'کباب‌سرا',
    inner: 'افزودن کباب‌سرا به علاقه‌مندی‌ها',
    draw: (p: { href?: string; onOpen: () => void; onInner: () => void }) => (
      <RestaurantCard
        r={{ name: 'کباب‌سرا', sub: 'کبابی' }}
        href={p.href}
        onOpen={p.onOpen}
        onFav={p.onInner}
      />
    ),
  },
  {
    kind: 'FoodCard',
    name: 'کباب برگ',
    inner: 'افزودن کباب برگ به سبد',
    draw: (p: { href?: string; onOpen: () => void; onInner: () => void }) => (
      <FoodCard f={food} href={p.href} onOpen={p.onOpen} onAdd={p.onInner} />
    ),
  },
  {
    kind: 'OrderCard',
    name: 'کباب‌سرا کد سفارش ۱۰۲۵۴ · امروز',
    inner: 'پیگیری',
    draw: (p: { href?: string; onOpen: () => void; onInner: () => void }) => (
      <OrderCard order={order} href={p.href} onOpen={p.onOpen} onAction={p.onInner} />
    ),
  },
];

describe.each(cases)('$kind', ({ name, inner, draw }) => {
  it('with href, is a link named by its visible title, and no button holds another', () => {
    const onOpen = vi.fn();
    const onInner = vi.fn();
    render(draw({ href: '/x/1', onOpen, onInner }));
    const link = screen.getByRole('link', { name });
    expect(link).toHaveAttribute('href', '/x/1');
    expect(link).not.toHaveAttribute('aria-label');
    expect(screen.queryByRole('button', { name })).toBeNull();
    expect(link.contains(screen.getByRole('button', { name: inner }))).toBe(false);

    // A plain click opens in place; the router is not asked to navigate.
    expect(fireEvent.click(link)).toBe(false);
    expect(onOpen).toHaveBeenCalledTimes(1);
    // Ctrl/Cmd-click is the browser's (a new tab at the real address).
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: inner }));
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('without href, keeps the old button card', () => {
    render(draw({ onOpen: vi.fn(), onInner: vi.fn() }));
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelector('[role="button"][tabindex="0"]')).not.toBeNull();
  });
});
