import { Button } from '@/components/base/Button';
import { goUrl, pathOf } from '../router/router';
import s from './payments.module.css';

type Tab = 'payments' | 'paymentMismatches' | 'refunds' | 'paymentRules';

/** The payment screens side by side: all payments, reconciliation mismatches, refunds, state rules. */
export function PaymentTabs({ current }: { current: Tab }) {
  const tab = (to: Tab, label: string) => (
    <Button
      variant={current === to ? 'primary' : 'secondary'}
      aria-pressed={current === to}
      onClick={() => current !== to && goUrl(pathOf(to))}
    >
      {label}
    </Button>
  );
  return (
    <div className={s.tabs} role="group" aria-label="بخش پرداخت‌ها">
      {tab('payments', 'همه‌ی پرداخت‌ها')}
      {tab('paymentMismatches', 'مغایرت‌ها')}
      {tab('refunds', 'بازپرداخت‌ها')}
      {tab('paymentRules', 'قوانین حالت‌ها')}
    </div>
  );
}
