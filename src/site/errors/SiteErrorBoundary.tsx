import { Component, type ReactNode } from 'react';
import type { ErrorKind } from '@/api/errors';
import { crashKind, reloadWhenOnline } from '@/errors/crash';
import { SiteErrorPage } from './SiteErrorPage';

interface Props {
  /** The open page: another page gets a fresh start after a crash. */
  page?: string;
  children: ReactNode;
}

/** Last line of defense: a render crash shows a full-page error (retry = reload), never a blank page. */
export class SiteErrorBoundary extends Component<Props, { crash: ErrorKind | null }> {
  state: { crash: ErrorKind | null } = { crash: null };

  static getDerivedStateFromError(error: unknown) {
    return { crash: crashKind(error) };
  }

  componentDidCatch(error: unknown) {
    console.error('[site] render crash', error);
    reloadWhenOnline(this.state.crash);
  }

  componentDidUpdate(prev: Props) {
    if (!this.state.crash || prev.page === this.props.page) return;
    reloadWhenOnline(null);
    this.setState({ crash: null });
  }

  componentWillUnmount() {
    reloadWhenOnline(null);
  }

  render() {
    return this.state.crash ? <SiteErrorPage kind={this.state.crash} /> : this.props.children;
  }
}
