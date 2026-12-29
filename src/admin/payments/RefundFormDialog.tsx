import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { formatMoney } from '@/lib/format';
import type { components } from '../api/schema';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import {
  DEFAULT_PAYER,
  PAYER_LABEL,
  parseRefund,
  REFUND_REASONS,
  type RefundErrors,
  type RefundForm,
  type RefundValues,
} from '../validation/refund';
import s from './payments.module.css';
import { BRAND } from '@/brand';

type Payment = components['schemas']['PaymentDetail'];

/**
 * «بازپرداخت» form (KAN-221): full or partial up to the server's refundable amount; the gateway, reference and
 * card are read-only; the payer (رستوران / دکون) is required. There is no input for another card or account —
 * only the payment's own card can receive the money. A cash order has no card: the result is a personal
 * discount code. The risky confirm (reason + password) comes next, in the parent.
 */
export function RefundFormDialog({
  payment: p,
  onSubmit,
  onClose,
}: {
  payment: Payment;
  onSubmit: (values: RefundValues) => void;
  onClose: () => void;
}) {
  const cash = p.state === 'CASH';
  const needsPayer = p.orderId !== null && p.mismatch?.type !== 'DUPLICATE';
  const [form, setForm] = useState<RefundForm>({
    mode: 'FULL',
    amount: '',
    payer: needsPayer ? '' : 'LOGHMECHI',
    reasonCode: '',
  });
  const [errors, setErrors] = useState<RefundErrors>({});
  const patch = (v: Partial<RefundForm>) => {
    setForm((f) => ({ ...f, ...v }));
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(v).map((k) => [k, undefined])) }));
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    const r = parseRefund(form, {
      refundable: p.refundableAmount,
      canPartial: p.canPartialRefund,
      needsPayer,
    });
    if (!r.ok) return setErrors(r.errors);
    onSubmit(r.data);
  }
  return (
    <AdminDialog title={cash ? 'بازپرداخت سفارش نقدی' : 'بازپرداخت به همان کارت'} onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        {cash ? (
          <p className={d.text}>
            این سفارش نقدی بوده و کارتی ندارد. نتیجه‌ی بازپرداخت یک کد تخفیف شخصی برای مشتری است که فقط یک بار
            به شما نشان داده می‌شود.
          </p>
        ) : (
          <>
            <p className={d.text}>
              مبلغ فقط به همان کارت و با همان شماره‌ی مرجع درگاه برمی‌گردد. امکان وارد کردن کارت یا حساب دیگر
              وجود ندارد.
            </p>
            <dl className={s.kv} aria-label="مقصد بازپرداخت">
              <dt>درگاه</dt>
              <dd>{p.gatewayName ?? '—'}</dd>
              <dt>شماره‌ی مرجع</dt>
              <dd>{p.gatewayRef ? <bdi dir="ltr">{p.gatewayRef}</bdi> : '—'}</dd>
              <dt>کارت</dt>
              <dd>
                <bdi dir="ltr">{p.cardMasked ?? '—'}</bdi> · {p.bank ?? '—'}
              </dd>
            </dl>
          </>
        )}
        <p className={s.hint}>حداکثر قابل بازپرداخت: {formatMoney(p.refundableAmount)}</p>
        <fieldset className={s.fieldset}>
          <legend>مبلغ</legend>
          <label>
            <input
              type="radio"
              name="mode"
              checked={form.mode === 'FULL'}
              onChange={() => patch({ mode: 'FULL' })}
            />{' '}
            کامل ({formatMoney(p.refundableAmount)})
          </label>
          {p.canPartialRefund ? (
            <label>
              <input
                type="radio"
                name="mode"
                checked={form.mode === 'PARTIAL'}
                onChange={() => patch({ mode: 'PARTIAL' })}
              />{' '}
              جزئی
            </label>
          ) : (
            <p className={s.hint}>{`بازپرداخت جزئی برای این پرداخت ممکن نیست.`}</p>
          )}
        </fieldset>
        {form.mode === 'PARTIAL' && p.canPartialRefund ? (
          <TextField
            label="مبلغ بازپرداخت"
            suffix="تومان"
            inputMode="numeric"
            ltr
            value={form.amount}
            onChange={(v) => patch({ amount: v })}
            error={errors.amount}
          />
        ) : null}
        <label>
          دلیل بازپرداخت
          <select
            value={form.reasonCode}
            onChange={(e) => {
              const reasonCode = e.target.value as RefundForm['reasonCode'];
              patch({
                reasonCode,
                ...(needsPayer && reasonCode ? { payer: DEFAULT_PAYER[reasonCode] } : {}),
              });
            }}
          >
            <option value="">انتخاب کنید</option>
            {REFUND_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        {errors.reasonCode ? <p className={d.er}>{errors.reasonCode}</p> : null}
        {needsPayer ? (
          <label>
            هزینه‌ی بازپرداخت با
            <select
              value={form.payer}
              onChange={(e) => patch({ payer: e.target.value as RefundForm['payer'] })}
            >
              <option value="">انتخاب کنید</option>
              {(Object.keys(PAYER_LABEL) as (keyof typeof PAYER_LABEL)[]).map((k) => (
                <option key={k} value={k}>
                  {PAYER_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className={s.hint}>این پرداخت سفارشی ندارد؛ هزینه‌ی بازپرداخت با {BRAND.name} است.</p>
        )}
        {errors.payer ? <p className={d.er}>{errors.payer}</p> : null}
        {errors.mode ? <p className={d.er}>{errors.mode}</p> : null}
        <div className={d.actions}>
          <Button variant="secondary" onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit">ادامه</Button>
        </div>
      </form>
    </AdminDialog>
  );
}
