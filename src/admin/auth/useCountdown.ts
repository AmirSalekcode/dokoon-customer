import { useEffect, useState } from 'react';
import { toFaDigits } from '@/lib/format';

/** Seconds left until `until` (ms timestamp), re-read every second; 0 once passed. */
export function useCountdown(until: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

/** ۱۴:۰۵ */
export const mmss = (sec: number) =>
  toFaDigits(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
