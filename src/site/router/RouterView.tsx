import { useLayoutEffect } from 'react';
import { useRouter } from './router';
import { SiteLink } from './SiteLink';

/**
 * Renders the page of the current URL. Screens arrive in the later site epics; until then each route is a
 * placeholder, and an unknown URL is a plain not-found page (the full error pages come with KAN-136).
 */
export function RouterView() {
  const url = useRouter((s) => s.url);
  const match = useRouter((s) => s.match);
  const pending = useRouter((s) => s.pending);
  const scrollY = useRouter((s) => s.scrollY);

  useLayoutEffect(() => {
    window.scrollTo?.(0, scrollY);
  }, [url, scrollY]);

  if (pending) return <div data-route="pending" aria-busy="true" />;
  if (!match) {
    return (
      <div data-route="notfound">
        <h1>صفحه پیدا نشد</h1>
        <SiteLink to="home">صفحه‌ی اصلی</SiteLink>
      </div>
    );
  }
  return (
    <div data-route={match.name}>
      <h1>دکون</h1>
    </div>
  );
}
