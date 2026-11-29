import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageContainer } from '../PageContainer/PageContainer';
import { Section } from './Section';

describe('PageContainer', () => {
  it('wraps its children in the marked container', () => {
    const { container } = render(<PageContainer>متن</PageContainer>);
    expect(container.firstElementChild).toHaveAttribute('data-container');
    expect(container).toHaveTextContent('متن');
  });
});

describe('Section', () => {
  it('is a labelled region with the page container inside', () => {
    const { container } = render(
      <Section id="how" labelledBy="how-title">
        <h2 id="how-title">چطور کار می‌کند</h2>
      </Section>,
    );
    const region = screen.getByRole('region', { name: 'چطور کار می‌کند' });
    expect(region).toHaveAttribute('id', 'how');
    expect(container.querySelector('section > [data-container]')).not.toBeNull();
  });
});
