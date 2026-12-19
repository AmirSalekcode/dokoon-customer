import { Button } from '@/components/base/Button';
import { useAdminSession } from '../auth/session';
import { goUrl, pathOf } from '../router/router';
import s from './review.module.css';

/** The two review queues side by side (KAN-227). A city admin has only the photos (Sheba is super only). */
export function ReviewTabs({ current }: { current: 'sheba' | 'photos' }) {
  const role = useAdminSession((st) => st.me?.role);
  if (role !== 'super') return null;
  const tab = (key: 'sheba' | 'photos', label: string, to: 'shebaRequests' | 'dishPhotos') => (
    <Button
      variant={current === key ? 'primary' : 'secondary'}
      aria-pressed={current === key}
      onClick={() => current !== key && goUrl(pathOf(to))}
    >
      {label}
    </Button>
  );
  return (
    <div className={s.tabs} role="group" aria-label="صف بررسی">
      {tab('sheba', 'تغییر شبا', 'shebaRequests')}
      {tab('photos', 'عکس غذاها', 'dishPhotos')}
    </div>
  );
}
