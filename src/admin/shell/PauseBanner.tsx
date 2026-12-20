import { useEffect } from 'react';
import { usePauses } from '../settings/pauseStore';
import s from './AdminShell.module.css';

/** «توقف سفارش‌گیری» banner under the header while any visible city is paused (KAN-237). */
export function PauseBanner() {
  const items = usePauses((st) => st.items);
  const load = usePauses((st) => st.load);
  useEffect(() => {
    void load();
  }, [load]);
  const paused = items.filter((c) => c.paused);
  if (!paused.length) return null;
  return (
    <div className={s.pause} role="status">
      سفارش‌گیری در {paused.map((c) => c.cityName).join('، ')} متوقف است.
    </div>
  );
}
