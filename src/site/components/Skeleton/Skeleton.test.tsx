import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { AsyncView } from '../AsyncView/AsyncView';
import { Skeleton, skeletonFor, type SkeletonVariant } from './Skeleton';

// KAN-239 (owner): loading between pages is a skeleton shaped like the page, not plain grey rows.
describe('Skeleton', () => {
  it.each<SkeletonVariant>(['grid', 'restaurant', 'page', 'list', 'detail'])(
    'the %s skeleton is one busy status for assistive technology',
    async (variant) => {
      const { container } = render(<Skeleton variant={variant} />);
      const status = screen.getByRole('status', { name: 'در حال بارگذاری' });
      expect(status).toHaveAttribute('aria-busy', 'true');
      expect(status).toHaveAttribute('data-skeleton', variant);
      expect(await axeViolations(container)).toEqual([]);
    },
  );

  it('is the loading state of AsyncView', () => {
    render(
      <AsyncView
        state={{ status: 'loading', reload: () => {} } as never}
        empty={{ title: '' }}
        loading="grid"
      >
        {() => null}
      </AsyncView>,
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-skeleton', 'grid');
  });

  it('picks the shape of the page being opened', () => {
    expect(skeletonFor('restaurants')).toBe('grid');
    expect(skeletonFor('search')).toBe('grid');
    expect(skeletonFor('restaurant')).toBe('restaurant');
    expect(skeletonFor('about')).toBe('page');
    expect(skeletonFor('track')).toBe('detail');
    expect(skeletonFor('orders')).toBe('list');
    expect(skeletonFor(undefined)).toBe('list');
  });
});
