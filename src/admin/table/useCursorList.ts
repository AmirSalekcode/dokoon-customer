import { useCallback, useEffect, useRef, useState } from 'react';

export interface CursorPage<T> {
  items: T[];
  nextCursor?: string | null;
}

/** «نمایش بیشتر» lists: loads the first page whenever `load` changes and drops answers of an older `load`. */
export function useCursorList<T>(load: (cursor?: string) => Promise<CursorPage<T> | undefined>) {
  const [state, setState] = useState<{ items: T[] | null; next: string | null; failed: boolean }>({
    items: null,
    next: null,
    failed: false,
  });
  const run = useRef(0);
  const fetchPage = useCallback(
    async (cursor?: string) => {
      const mine = ++run.current;
      const page = await load(cursor).catch(() => undefined);
      if (mine !== run.current) return;
      setState((old) =>
        page
          ? {
              items: cursor && old.items ? [...old.items, ...page.items] : page.items,
              next: page.nextCursor ?? null,
              failed: false,
            }
          : { ...old, failed: true },
      );
    },
    [load],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new filter starts from an empty list
    setState({ items: null, next: null, failed: false });
    void fetchPage();
    const latest = run;
    return () => void latest.current++;
  }, [fetchPage]);
  return {
    ...state,
    reload: () => void fetchPage(),
    more: () => void fetchPage(state.next ?? undefined),
  };
}
