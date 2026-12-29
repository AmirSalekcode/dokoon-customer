import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { formatMoney } from '@/lib/format';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import { jalaliDayText } from '../marketing/dayText';
import { closedWeeks } from './weeks';

export interface FinalizeTarget {
  kind: 'restaurant' | 'courier' | 'fleet';
  id: string;
  cityId: string;
  name: string;
}
const weekText = (w: { from: string; to: string }) => `${jalaliDayText(w.from)} تا ${jalaliDayText(w.to)}`;

/**
 * «بستن تسویه» (D-262): the server gathers the unsettled deliveries into one statement, which then shows up on
 * the settlement pages for payout. A restaurant closes everything so far; a courier or fleet one finished week.
 */
export function FinalizeDialog({ target: t, onClose }: { target: FinalizeTarget; onClose: () => void }) {
  const [weeks] = useState(() => closedWeeks(new Date(), 8));
  const [week, setWeek] = useState(weeks[0].from);
  const [ask, setAsk] = useState(t.kind === 'restaurant');
  const chosen = weeks.find((w) => w.from === week) ?? weeks[0];

  if (!ask)
    return (
      <AdminDialog title={`بستن تسویه · ${t.name}`} onClose={onClose}>
        <div className={d.form}>
          <p className={d.text}>هفته از شنبه تا جمعه است و فقط هفته‌ی تمام‌شده بسته می‌شود.</p>
          <label>
            هفته
            <select value={week} onChange={(e) => setWeek(e.target.value)}>
              {weeks.map((w) => (
                <option key={w.from} value={w.from}>
                  {weekText(w)}
                </option>
              ))}
            </select>
          </label>
          <div className={d.actions}>
            <Button variant="secondary" onClick={onClose}>
              انصراف
            </Button>
            <Button onClick={() => setAsk(true)}>ادامه</Button>
          </div>
        </div>
      </AdminDialog>
    );
  return (
    <RiskyActionDialog
      title={`بستن تسویه · ${t.name}`}
      text="سرور سفارش‌های تسویه‌نشده را در یک صورت‌حساب می‌بندد. صورت‌حساب بسته‌شده دیگر عوض نمی‌شود و برای واریز در صفحه‌ی تسویه می‌آید."
      changes={[
        {
          label: 'بازه',
          before: 'تسویه‌نشده',
          after: t.kind === 'restaurant' ? 'همه‌ی سفارش‌ها تا الان' : weekText(chosen),
        },
      ]}
      confirmLabel="بستن تسویه"
      tone="primary"
      successMessage={(data) =>
        `صورت‌حساب بسته شد؛ خالص: ${formatMoney((data as { net?: number } | undefined)?.net ?? 0)}`
      }
      submit={(confirm, key) => {
        const header = { 'Idempotency-Key': key };
        return t.kind === 'restaurant'
          ? adminApi().POST('/admin/settlements/restaurants/{id}/finalize', {
              params: { path: { id: t.id }, header },
              body: { cityId: t.cityId, ...confirm },
            })
          : adminApi().POST('/admin/settlements/couriers/{id}/finalize', {
              params: { path: { id: t.id }, header },
              body: { cityId: t.cityId, isFleet: t.kind === 'fleet', periodStart: chosen.from, ...confirm },
            });
      }}
      onDone={onClose}
      onClose={onClose}
      onReload={onClose}
    />
  );
}
