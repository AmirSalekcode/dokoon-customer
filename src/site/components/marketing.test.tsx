import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { FeatureCard } from './FeatureCard/FeatureCard';
import { Marquee } from './Marquee/Marquee';
import { SectionHead } from './SectionHead/SectionHead';
import { StatsStrip } from './StatsStrip/StatsStrip';
import { StepCard } from './StepCard/StepCard';
import { BRAND } from '@/brand';

// KAN-131: data-driven marketing components, Persian numerals, no axe violations.
describe('SectionHead', () => {
  it('renders eyebrow, an h2 with the given id and the text', async () => {
    const { container } = render(
      <SectionHead id="how-title" eyebrow="سه قدم" title="چطور کار می‌کند" text="ساده و سریع" />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'چطور کار می‌کند' })).toHaveAttribute(
      'id',
      'how-title',
    );
    expect(container).toHaveTextContent('سه قدم');
    expect(container).toHaveTextContent('ساده و سریع');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('FeatureCard', () => {
  it('renders from props with a decorative icon', async () => {
    const { container } = render(
      <FeatureCard icon="M4 4h16" title="تحویل سریع" text="غذای گرم دم در" tone="orange" />,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'تحویل سریع' })).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden');
    expect(container.firstElementChild).toHaveAttribute('data-tone', 'orange');
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('StepCard', () => {
  it('shows the step number in Persian digits', async () => {
    const { container } = render(<StepCard step={2} art="dk-burger" title="انتخاب غذا" text="از منو" />);
    expect(container).toHaveTextContent('۲');
    expect(screen.getByRole('heading', { level: 3, name: 'انتخاب غذا' })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('StatsStrip', () => {
  it('lists each figure with Persian numerals and its label', async () => {
    const { container } = render(
      <StatsStrip
        label={`${BRAND.name} در یک نگاه`}
        stats={[
          { value: 1200, suffix: '+', label: 'سفارش' },
          { value: 35, label: 'رستوران' },
        ]}
      />,
    );
    expect(screen.getByRole('list', { name: `${BRAND.name} در یک نگاه` })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('۱٬۲۰۰+');
    expect(items[0]).toHaveTextContent('سفارش');
    expect(items[1]).toHaveTextContent('۳۵');
    expect(await axeViolations(container)).toEqual([]);
  });

  // KAN-194: icons in circles for every figure; the number counts up on screen but is read whole.
  it('gives every figure an icon and the whole number to assistive tech', () => {
    render(<StatsStrip label="آمار" stats={[{ value: 120, suffix: '+', label: 'رستوران همکار' }]} />);
    const item = screen.getByRole('listitem');
    expect(item.querySelector('[data-stat-icon] svg')).not.toBeNull();
    expect(item.querySelector('.visually-hidden')).toHaveTextContent('۱۲۰+ رستوران همکار');
  });

  it('renders nothing without figures', () => {
    expect(render(<StatsStrip label="آمار" stats={[]} />).container).toBeEmptyDOMElement();
  });
});

describe('Marquee', () => {
  it('reads the items once; the looping copy is hidden from assistive tech', async () => {
    const { container } = render(
      <Marquee label="غذاهای محبوب" items={[{ art: 'dk-burger', label: 'برگر' }]} />,
    );
    expect(screen.getByRole('region', { name: 'غذاهای محبوب' })).toBeInTheDocument();
    const lists = container.querySelectorAll('ul');
    expect(lists).toHaveLength(2);
    expect(lists[1]).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(await axeViolations(container)).toEqual([]);
  });
});
