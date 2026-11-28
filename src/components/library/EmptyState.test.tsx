import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('<EmptyState />', () => {
  it('titles with h4 by default and with the given level when asked (heading order)', () => {
    const { rerender } = render(<EmptyState title="خالی" />);
    expect(screen.getByRole('heading', { name: 'خالی', level: 4 })).toBeInTheDocument();
    rerender(<EmptyState title="خالی" level={2} />);
    expect(screen.getByRole('heading', { name: 'خالی', level: 2 })).toBeInTheDocument();
  });
});
