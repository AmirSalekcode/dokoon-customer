import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import {
  normalizeCode,
  parseCode,
  type CodeErrors,
  type CodeForm,
  type CodeValues,
} from '../validation/discountCode';
import { DayField } from './DayField';
import m from './marketing.module.css';
import { BRAND } from '@/brand';

type Preview = components['schemas']['DiscountPreview'];
type Row = { id: string; name: string };

/** The server's numbers for a sample order; nothing here is computed in the panel (D-204). */
export function PreviewBox({ p }: { p: Preview }) {
  const row = (label: string, v: string) => (
    <tr>
      <th scope="row">{label}</th>
      <td>{v}</td>
    </tr>
  );
  return (
    <table className={m.table} aria-label="پیش‌نمایش سهم‌ها">
      <tbody>
        {row('جمع غذا', formatMoney(p.itemsTotal))}
        {row('هزینه‌ی ارسال', formatMoney(p.deliveryFee))}
        {row('مبلغ تخفیف', formatMoney(p.discount))}
        {row('مشتری می‌پردازد', formatMoney(p.customerPays))}
        {row(`کمیسیون (${toFaDigits(p.commissionRate)}٪)`, formatMoney(p.commission))}
        {row('سهم رستوران', formatMoney(p.restaurantShare))}
        {row(`هزینه‌ی ${BRAND.name} برای تخفیف`, formatMoney(p.loghmechiCost))}
      </tbody>
    </table>
  );
}

/**
 * New campaign code (KAN-233, prototype «کد تخفیف جدید»): who pays (Dokoon → the restaurant keeps its full
 * share; a restaurant → taken from that restaurant's share), amount, limits and a Jalali expiry. The share
 * preview is asked from the server on every valid change.
 */
export function DiscountCodeFormDialog({
  today,
  restaurants,
  saving,
  failure,
  onSubmit,
  onClose,
}: {
  today: string;
  restaurants: readonly Row[];
  saving: boolean;
  failure: string;
  onSubmit: (v: CodeValues) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState<CodeForm>({
    code: '',
    payer: 'LOGHMECHI',
    restaurantId: '',
    type: 'PERCENT',
    value: '',
    cap: '',
    minOrder: '',
    usageLimit: '100',
    perUserLimit: '1',
    expiresDay: '',
  });
  const [errors, setErrors] = useState<CodeErrors>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const set =
    <K extends keyof CodeForm>(k: K) =>
    (v: CodeForm[K]) => {
      setF((x) => ({ ...x, [k]: v }));
      setErrors((e) => ({ ...e, [k]: undefined }));
    };

  const probe = parseCode(
    { ...f, code: 'PREVIEW', restaurantId: 'x', usageLimit: '1', expiresDay: today },
    today,
  );
  const body = probe.ok ? probe.data : null;
  const key = body ? `${body.payer}|${body.type}|${body.value}|${body.cap ?? ''}` : '';
  useEffect(() => {
    if (!body) return;
    let live = true;
    adminApi()
      .POST('/admin/discount-codes/preview', {
        body: { payer: body.payer, type: body.type, value: body.value, cap: body.cap },
      })
      .then(
        ({ data }) => live && setPreview(data ?? null),
        () => live && setPreview(null),
      );
    return () => {
      live = false;
    };
    // `key` carries every field of `body` that matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const r = parseCode(f, today);
    if (!r.ok) return setErrors(r.errors);
    onSubmit(r.data);
  }
  return (
    <AdminDialog title="کد تخفیف جدید" onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <label>
          تخفیف از حساب چه کسی کم شود؟
          <select value={f.payer} onChange={(e) => set('payer')(e.target.value as CodeForm['payer'])}>
            <option value="LOGHMECHI">{BRAND.name} (رستوران سهم کامل را می‌گیرد)</option>
            <option value="RESTAURANT">یک رستوران مشخص (از سهم همان رستوران کم می‌شود)</option>
          </select>
        </label>
        {f.payer === 'RESTAURANT' ? (
          <label>
            کدام رستوران؟
            <select value={f.restaurantId} onChange={(e) => set('restaurantId')(e.target.value)}>
              <option value="">انتخاب کنید</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {errors.restaurantId ? (
              <span className={m.err} role="alert">
                {errors.restaurantId}
              </span>
            ) : null}
          </label>
        ) : null}
        <TextField
          label="کد"
          ltr
          value={f.code}
          onChange={(v) => set('code')(normalizeCode(v))}
          error={errors.code}
          maxLength={20}
        />
        <label>
          نوع تخفیف
          <select value={f.type} onChange={(e) => set('type')(e.target.value as CodeForm['type'])}>
            <option value="PERCENT">درصدی</option>
            <option value="AMOUNT">مبلغ ثابت</option>
          </select>
        </label>
        <TextField
          label="مقدار"
          ltr
          numeric
          suffix={f.type === 'PERCENT' ? 'درصد' : 'تومان'}
          value={f.value}
          onChange={set('value')}
          error={errors.value}
        />
        {f.type === 'PERCENT' ? (
          <TextField
            label="سقف تخفیف برای هر سفارش"
            ltr
            numeric
            suffix="تومان"
            hint="خالی یعنی بدون سقف"
            value={f.cap}
            onChange={set('cap')}
            error={errors.cap}
          />
        ) : null}
        <TextField
          label="حداقل مبلغ سفارش"
          ltr
          numeric
          suffix="تومان"
          value={f.minOrder}
          onChange={set('minOrder')}
          error={errors.minOrder}
        />
        <div className={m.days}>
          <TextField
            label="تعداد کل استفاده"
            ltr
            numeric
            value={f.usageLimit}
            onChange={set('usageLimit')}
            error={errors.usageLimit}
          />
          <TextField
            label="تعداد برای هر مشتری"
            ltr
            numeric
            value={f.perUserLimit}
            onChange={set('perUserLimit')}
            error={errors.perUserLimit}
          />
        </div>
        <DayField
          label="روز انقضا"
          value={f.expiresDay}
          min={today}
          onChange={set('expiresDay')}
          error={errors.expiresDay}
        />
        {preview ? (
          <>
            <p className={m.sum}>
              نمونه: سفارش {formatNumber(preview.itemsTotal)} تومان غذا و {formatNumber(preview.deliveryFee)}{' '}
              تومان ارسال. اعداد را سرور حساب می‌کند.
            </p>
            <PreviewBox p={preview} />
          </>
        ) : null}
        {failure ? (
          <p role="alert" className={m.err}>
            {failure}
          </p>
        ) : null}
        <div className={d.actions}>
          <Button variant="secondary" onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" loading={saving}>
            ساخت کد
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
