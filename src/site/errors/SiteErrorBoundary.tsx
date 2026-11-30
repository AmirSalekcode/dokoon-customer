import { Component, type ReactNode } from 'react';
import { SiteErrorPage } from './SiteErrorPage';

/** Last line of defense: a render crash shows the 500 page (retry = reload), never a blank page. */
export class SiteErrorBoundary extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[site] render crash', error);
  }

  render() {
    return this.state.crashed ? <SiteErrorPage kind="e500" /> : this.props.children;
  }
}
