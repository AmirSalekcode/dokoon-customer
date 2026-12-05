import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ContactRow } from './ContactRow';

describe('ContactRow', () => {
  it('keeps the app label «تماس با …» by default', () => {
    render(<ContactRow title="تلفن" sub="هر روز" href="tel:+98310" />);
    expect(screen.getByRole('link')).toHaveAttribute('aria-label', 'تماس با تلفن');
  });

  // KAN-177: axe label-content-name-mismatch — the accessible name must contain the visible text.
  it('with nameFromContent, the name is the visible text with a hidden «تماس با» before it', () => {
    render(<ContactRow title="تلفن" sub="هر روز" href="tel:+98310" nameFromContent />);
    const link = screen.getByRole('link', { name: 'تماس با تلفن هر روز' });
    expect(link).not.toHaveAttribute('aria-label');
  });
});
