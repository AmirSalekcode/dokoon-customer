import { useLayoutEffect } from 'react';
import { LoadingState } from '@/components/library/LoadingState';
import { loadSession, useSiteSession } from '../auth/session';
import { SiteErrorPage } from '../errors/SiteErrorPage';
import { useRouter } from './router';
import { ROUTES } from './routes';

/**
 * Renders the page of the current URL. Screens arrive in the later site epics; until then each route is a
 * placeholder.
 */
export function RouterView() {
  const url = useRouter((s) => s.url);
  const match = useRouter((s) => s.match);
  const pending = useRouter((s) => s.pending);
  const scrollY = useRouter((s) => s.scrollY);
  const sessionError = useSiteSession((s) => s.error);

  useLayoutEffect(() => {
    window.scrollTo?.(0, scrollY);
  }, [url, scrollY]);

  if (!match) {
    return (
      <div data-route="notfound">
        <SiteErrorPage kind="e404" />
      </div>
    );
  }
  if (pending) {
    const { auth } = ROUTES[match.name];
    // The session could not be read: say so instead of pretending the user is a guest.
    if (sessionError && auth !== 'public')
      return <SiteErrorPage kind={sessionError} onRetry={() => void loadSession(auth)} />;
    return (
      <div data-route="pending">
        <LoadingState variant="list" />
      </div>
    );
  }
  return (
    <div data-route={match.name}>
      <h1>دکون</h1>
    </div>
  );
}
