import { useEffect, useState } from 'react';
import { loadSiteDemo, type SiteDemoData } from './demo';

/** The design sample data in dev and mock builds; always null in production (KAN-128). */
export function useSiteDemo(): SiteDemoData | null {
  const [demo, setDemo] = useState<SiteDemoData | null>(null);
  useEffect(() => {
    let alive = true;
    void loadSiteDemo().then((data) => alive && setDemo(data));
    return () => {
      alive = false;
    };
  }, []);
  return demo;
}
