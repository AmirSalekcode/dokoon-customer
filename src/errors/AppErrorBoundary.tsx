import { Component, type ReactNode } from 'react';
import type { ErrorKind } from '@/api/errors';
import { ErrorPage } from '@/components/library/ErrorPage';
import { ERROR_CONTENT } from '@/errors/errorContent';
import { crashKind, reloadWhenOnline } from './crash';

/** Last line of defense: a render crash shows a full-page error (retry = reload), never a blank screen. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { crash: ErrorKind | null }> {
  state: { crash: ErrorKind | null } = { crash: null };

  static getDerivedStateFromError(error: unknown) {
    return { crash: crashKind(error) };
  }

  componentDidCatch(error: unknown) {
    console.error('[app] render crash', error);
    reloadWhenOnline(this.state.crash);
  }

  componentWillUnmount() {
    reloadWhenOnline(null);
  }

  render() {
    if (!this.state.crash) return this.props.children;
    const c = ERROR_CONTENT[this.state.crash];
    return (
      <div className="app-frame" lang="fa" dir="rtl">
        <ErrorPage
          code={c.code}
          title={c.title}
          text={c.text}
          d={c.d}
          cta={c.cta}
          onPrimary={() => location.reload()}
        />
      </div>
    );
  }
}
