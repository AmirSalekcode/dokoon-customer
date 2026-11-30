import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastHost } from '@/components/base/Toast';
import { useToast } from '@/ui/toast';
import { axeViolations } from '@/site/test/axe';
import { CardGrid } from './CardGrid/CardGrid';

// KAN-133: the only website differences of the shared components.
describe('ToastHost', () => {
  it('stays inside the app frame by default and can be fixed to the page', () => {
    const { rerender } = render(<ToastHost />);
    expect(screen.getByRole('status')).not.toHaveAttribute('data-placement');
    rerender(<ToastHost placement="page" />);
    expect(screen.getByRole('status')).toHaveAttribute('data-placement', 'page');
    act(() => useToast.setState({ toasts: [] }));
  });
});

describe('CardGrid', () => {
  it('lists its cards', async () => {
    const { container } = render(
      <CardGrid label="رستوران‌ها">{[<span key="a">الف</span>, <span key="b">ب</span>]}</CardGrid>,
    );
    expect(screen.getByRole('list', { name: 'رستوران‌ها' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(await axeViolations(container)).toEqual([]);
  });
});
