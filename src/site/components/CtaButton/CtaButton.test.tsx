import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { CtaButton } from './CtaButton';

describe('CtaButton', () => {
  it('is a link when it has an address', async () => {
    const { container } = render(<CtaButton href="/restaurants">سفارش غذا</CtaButton>);
    expect(screen.getByRole('link', { name: 'سفارش غذا' })).toHaveAttribute('href', '/restaurants');
    expect(await axeViolations(container)).toEqual([]);
  });

  it('is a button otherwise and reports presses', () => {
    const press = vi.fn();
    render(<CtaButton onClick={press}>ادامه</CtaButton>);
    fireEvent.click(screen.getByRole('button', { name: 'ادامه' }));
    expect(press).toHaveBeenCalledOnce();
  });

  it('renders no link for an unsafe address', () => {
    render(<CtaButton href="javascript:alert(1)">باز کردن</CtaButton>);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'باز کردن' })).toBeDisabled();
  });

  it('takes a tone and a size', () => {
    render(
      <CtaButton tone="ghost" size="lg">
        بیشتر
      </CtaButton>,
    );
    expect(screen.getByRole('button')).toHaveAttribute('data-tone', 'ghost');
    expect(screen.getByRole('button')).toHaveAttribute('data-size', 'lg');
  });
});
