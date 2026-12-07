import { useEffect, type ReactNode } from 'react';
import { ApiError } from '@/api/errors';
import { EmptyState, type EmptyStateProps } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { SiteErrorPage } from '../../errors/SiteErrorPage';
import { Skeleton, type SkeletonVariant } from '../Skeleton/Skeleton';
import type { SiteQuery } from '../../lib/useSiteQuery';
import { replaceUrl } from '../../router/router';
import { buildPath } from '../../router/routes';

export interface AsyncViewProps<T> {
  state: SiteQuery<T>;
  isEmpty?: (data: T) => boolean;
  empty: EmptyStateProps;
  /** Shape of the loading skeleton (KAN-239). */
  loading?: SkeletonVariant;
  children: (data: T) => ReactNode;
}

/**
 * The four states of every list and page: loading, empty, error (full page or inline) and offline.
 * An expired session goes to login and comes back here afterwards.
 */
export function AsyncView<T>({ state, isEmpty, empty, loading = 'list', children }: AsyncViewProps<T>) {
  const error = state.status === 'error' ? state.error : null;
  const kind = error instanceof ApiError ? error.kind : null;

  useEffect(() => {
    if (kind !== 'e401') return;
    replaceUrl(buildPath('login', {}, { after: window.location.pathname + window.location.search }));
  }, [kind]);

  if (state.status === 'loading' || kind === 'e401') return <Skeleton variant={loading} inset={false} />;
  if (state.status === 'error') {
    return kind ? (
      <SiteErrorPage kind={kind} onRetry={state.reload} />
    ) : (
      <ErrorState onRetry={state.reload} />
    );
  }
  if (isEmpty?.(state.data)) return <EmptyState level={2} {...empty} />;
  return <>{children(state.data)}</>;
}
