import { Button } from '@/components/base/Button';
import { goUrl, pathOf, type RouteName } from '../router/router';
import s from './finance.module.css';

/** The restaurant money screens side by side: settlements and the cash debts (KAN-228). */
export function FinanceTabs({ current }: { current: 'settlements' | 'restaurantDebts' }) {
  const tab = (to: 'settlements' | 'restaurantDebts', label: string) => (
    <Button
      variant={current === to ? 'primary' : 'secondary'}
      aria-pressed={current === to}
      onClick={() => current !== to && goUrl(pathOf(to as RouteName))}
    >
      {label}
    </Button>
  );
  return (
    <div className={s.tabs} role="group" aria-label="بخش مالی رستوران">
      {tab('settlements', 'تسویه‌ها')}
      {tab('restaurantDebts', 'بدهی نقدی رستوران‌ها')}
    </div>
  );
}
