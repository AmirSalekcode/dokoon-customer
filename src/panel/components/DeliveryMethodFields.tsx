import { useId } from 'react';
import { TextField } from '@/components/base/TextField';
import { SelectCard } from '@/components/library/SelectCard';
import {
  CHOOSE_PROVIDER,
  deliveryFormErrors,
  feeHint,
  kmDisplay,
  kmHint,
  parseKm,
  PROVIDER_CARDS,
  type DeliveryErrors,
  type DeliveryForm,
  type OwnCourierLimits,
} from '../delivery/method';
import s from './DeliveryMethodFields.module.css';

export interface DeliveryMethodFieldsProps {
  value: DeliveryForm;
  limits: OwnCourierLimits | null;
  /** Field errors of the server's 422 (`fields`), shown until the field changes. */
  serverErrors?: DeliveryErrors;
  /** Shown while no method is chosen. */
  prompt?: string;
  onChange: (next: DeliveryForm, changed: keyof DeliveryForm) => void;
}

/**
 * «روش ارسال» (KAN-261, D-207/D-214): two cards (own courier / Dokoon courier); fee and radius only for
 * the own courier, with the admin limits as hints. Used by the delivery settings and the registration.
 */
export function DeliveryMethodFields({
  value,
  limits,
  serverErrors = {},
  prompt = `${CHOOSE_PROVIDER}؛ تا آن موقع مشتری فقط مراجعهٔ حضوری می‌بیند.`,
  onChange,
}: DeliveryMethodFieldsProps) {
  const id = useId();
  const local = deliveryFormErrors(value, limits);
  // An empty field only disables saving; its message shows once something is typed.
  const err = (k: 'ownCourierFee' | 'ownCourierRadiusKm', raw: string) =>
    serverErrors[k] ?? (raw ? local[k] : undefined);
  const set = (patch: Partial<DeliveryForm>, k: keyof DeliveryForm) => onChange({ ...value, ...patch }, k);

  return (
    <section className={s.box} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className={s.sh}>
        روش ارسال
      </h2>
      {!value.provider ? (
        <p className={s.prompt} role="status">
          {prompt}
        </p>
      ) : null}
      <div role="radiogroup" aria-labelledby={`${id}-h`} className={s.cards}>
        {PROVIDER_CARDS.map((c) => (
          <SelectCard
            key={c.value}
            radio
            title={c.title}
            sub={c.sub}
            icon={c.icon}
            selected={value.provider === c.value}
            onPick={() => set({ provider: c.value }, 'provider')}
          />
        ))}
      </div>
      {serverErrors.deliveryProvider ? (
        <p className={s.err} role="alert">
          {serverErrors.deliveryProvider}
        </p>
      ) : null}
      {value.provider === 'RESTAURANT' ? (
        <div className={s.fields}>
          <TextField
            label="هزینه‌ی ارسال"
            numeric
            maxDigits={9}
            suffix="تومان"
            value={value.fee}
            onChange={(v) => set({ fee: v }, 'fee')}
            hint={feeHint(limits)}
            error={err('ownCourierFee', value.fee)}
          />
          <TextField
            label="شعاع ارسال"
            inputMode="decimal"
            dir="ltr"
            suffix="کیلومتر"
            value={kmDisplay(value.km)}
            onChange={(v) => set({ km: parseKm(v) }, 'km')}
            hint={kmHint(limits)}
            error={err('ownCourierRadiusKm', value.km)}
          />
        </div>
      ) : null}
    </section>
  );
}
