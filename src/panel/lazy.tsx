import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';

/**
 * Code-splitting helper for the restaurant panel. Every split component is its own chunk that loads on first
 * use (or earlier through `preload`). Once the chunk is in, the real component renders directly (no Suspense
 * flash, and callers stay synchronous), so a screen opened a second time never shows the fallback.
 */
type Loader<P> = () => Promise<{ default: ComponentType<P> }>;

const preloaders = new Set<() => Promise<void>>();

export function splitComponent<P extends object = object>(load: Loader<P>, fallback: ReactNode = null) {
  const Lazy = lazy(load);
  let loaded: ComponentType<P> | null = null;
  const preload = () => {
    const p = load().then(
      (m) => {
        loaded = m.default;
      },
      () => undefined, // a failed prefetch is retried by the real render (which then shows the error page)
    );
    return p;
  };
  preloaders.add(preload);
  const Split = (props: P) => {
    if (loaded) {
      const Ready = loaded;
      return <Ready {...props} />;
    }
    return (
      <Suspense fallback={fallback}>
        <Lazy {...props} />
      </Suspense>
    );
  };
  return { Component: Split, preload };
}

/** Test helper: loads every split component defined so far (tests render screens synchronously). */
export async function settleSplitComponents() {
  await Promise.all([...preloaders].map((p) => p()));
}
