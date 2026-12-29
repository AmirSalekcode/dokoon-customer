import { useEffect, useState } from 'react';
import { ActionBar } from '@/components/library/ActionBar';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { ToggleRow } from '@/components/library/ToggleRow';
import { TopBar } from '@/components/library/TopBar';
import { toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { RestaurantSettings } from '../../api/types';
import { DeliveryMethodFields } from '../../components/DeliveryMethodFields';
import {
  cashSub,
  deliveryBody,
  deliveryFormErrors,
  FIELD_OF,
  formOf,
  NEW_ORDERS_ONLY,
  type DeliveryErrors,
  type DeliveryForm,
} from '../../delivery/method';
import { FALLBACK_SUB, FALLBACK_TITLE } from '../../delivery/availability';
import { usePanelNav } from '../../nav/nav';
import { askConfirm } from '../../shell/confirm';
import { PANEL_TOAST_MS } from '../../shell/openSwitch';
import { ETA_MAX, ETA_MIN, stepEta, useSettings } from '../../state/settings';
import s from './account.module.css';

function Stepper({
  label,
  value,
  onUp,
  onDown,
  upOff,
  downOff,
}: {
  label: string;
  value: number;
  onUp: () => void;
  onDown: () => void;
  upOff: boolean;
  downOff: boolean;
}) {
  return (
    <div className={s.stepper}>
      <span>{label}</span>
      <button type="button" aria-label={`افزایش ${label}`} disabled={upOff} onClick={onUp}>
        +
      </button>
      <output aria-label={label} aria-live="polite">
        {toFaDigits(value)} دقیقه
      </output>
      <button type="button" aria-label={`کاهش ${label}`} disabled={downOff} onClick={onDown}>
        −
      </button>
    </div>
  );
}

/**
 * Delivery & payment (KAN-69, KAN-261): delivery method (own courier with fee + radius, or Dokoon courier),
 * cash on delivery, extras (option groups) for the whole restaurant, and the default prep range (5..120,
 * step 5, max ≥ min). A delivery-method change is confirmed first: it only applies to new orders (D-207).
 */
export function DeliveryScreen() {
  const saved = useSettings((st) => st.settings);
  const status = useSettings((st) => st.status);
  // Edits live in `draft`; until the first edit the form shows the server's settings.
  const [draft, setCfg] = useState<RestaurantSettings | null>(null);
  const cfg = draft ?? saved;
  const [method, setMethod] = useState<DeliveryForm | null>(null);
  const form = method ?? (cfg ? formOf(cfg) : null);
  const [saving, setSaving] = useState(false);
  const [serverErr, setServerErr] = useState<{ message: string; fields: DeliveryErrors } | null>(null);

  useEffect(() => {
    void useSettings.getState().load();
  }, []);

  const nav = usePanelNav.getState;
  const limits = cfg?.ownCourierLimits ?? null;
  const base = saved ? formOf(saved) : null;
  const methodDirty =
    !!form &&
    !!base &&
    (form.provider !== base.provider ||
      (form.provider === 'RESTAURANT' && (form.fee !== base.fee || form.km !== base.km)));
  const dirty =
    methodDirty ||
    (!!cfg &&
      !!saved &&
      (['allowCash', 'allowExtras', 'fallbackToLoghmechi', 'etaMin', 'etaMax'] as const).some(
        (k) => cfg[k] !== saved[k],
      ));
  // A restaurant without a method may still save other settings; a chosen method must be complete.
  const methodOk = !!form && (!form.provider || !Object.keys(deliveryFormErrors(form, limits)).length);
  const min = cfg?.etaMin ?? ETA_MIN;
  const max = cfg?.etaMax ?? min;
  const eta = (which: 'min' | 'max', dir: 1 | -1) =>
    cfg && setCfg({ ...cfg, ...stepEta(cfg.etaMin ?? ETA_MIN, cfg.etaMax ?? ETA_MIN, which, dir) });

  /** PUT; true when saved (the toast and back follow), false with the error shown inline. */
  const put = async (): Promise<boolean> => {
    if (!cfg || !form) return false;
    const next: RestaurantSettings = { ...cfg };
    if (form.provider && methodDirty) Object.assign(next, deliveryBody({ ...form, provider: form.provider }));
    setSaving(true);
    const err = await useSettings.getState().save(next);
    setSaving(false);
    if (err) setServerErr({ message: err.message, fields: (err.fields ?? {}) as DeliveryErrors });
    return !err;
  };
  const done = () => {
    toast('تنظیمات ذخیره شد', 'success', PANEL_TOAST_MS);
    nav().back();
  };
  const save = () => {
    if (!cfg || saving || !dirty || !methodOk) return;
    setServerErr(null);
    if (methodDirty)
      askConfirm({
        title: 'روش ارسال تغییر کند؟',
        text: NEW_ORDERS_ONLY,
        confirmLabel: 'ذخیره',
        tone: 'ok',
        onConfirm: put,
        after: done,
      });
    else void put().then((ok) => ok && done());
  };

  return (
    <div className={s.wrap}>
      <TopBar title="تنظیمات تحویل و پرداخت" onBack={() => nav().back()} />
      <div className={s.body}>
        {!cfg && status === 'error' ? (
          <ErrorState text="تنظیمات دریافت نشد." onRetry={() => void useSettings.getState().load()} />
        ) : null}
        {!cfg && status !== 'error' ? <LoadingState variant="list" rows={3} /> : null}
        {cfg && form ? (
          <>
            <DeliveryMethodFields
              value={form}
              limits={limits}
              serverErrors={serverErr?.fields}
              onChange={(next, changed) => {
                setMethod(next);
                if (serverErr) {
                  const { [FIELD_OF[changed]]: _gone, ...fields } = serverErr.fields;
                  setServerErr({ ...serverErr, fields });
                }
              }}
            />
            {serverErr ? (
              <p className={s.err} role="alert">
                {serverErr.message}
              </p>
            ) : null}
            <ToggleRow
              title="پرداخت نقدی هنگام تحویل"
              sub={cashSub(form.provider)}
              on={!!cfg.allowCash}
              onFlip={() => setCfg({ ...cfg, allowCash: !cfg.allowCash })}
            />
            {form.provider === 'RESTAURANT' ? (
              <ToggleRow
                title={FALLBACK_TITLE}
                sub={FALLBACK_SUB}
                on={cfg.fallbackToLoghmechi !== false}
                onFlip={() => setCfg({ ...cfg, fallbackToLoghmechi: cfg.fallbackToLoghmechi === false })}
              />
            ) : null}
            <ToggleRow
              title="افزودنی و گزینه‌ها"
              sub="اگر خاموش باشد، مشتری گزینه‌ای برای غذاها نمی‌بیند"
              on={!!cfg.allowExtras}
              onFlip={() => setCfg({ ...cfg, allowExtras: !cfg.allowExtras })}
            />
            <h2 className={s.sh}>بازه‌ی پیش‌فرض آماده‌سازی</h2>
            <p className={s.note}>
              هنگام پذیرش هر سفارش می‌توانید زمان دقیق را تغییر دهید. مشتری فقط زمان تحویل را می‌بیند.
            </p>
            <Stepper
              label="حداقل زمان"
              value={min}
              onUp={() => eta('min', 1)}
              onDown={() => eta('min', -1)}
              upOff={min >= ETA_MAX}
              downOff={min <= ETA_MIN}
            />
            <Stepper
              label="حداکثر زمان"
              value={max}
              onUp={() => eta('max', 1)}
              onDown={() => eta('max', -1)}
              upOff={max >= ETA_MAX}
              downOff={max <= ETA_MIN}
            />
          </>
        ) : null}
      </div>
      <div className={s.dock}>
        <ActionBar label="ذخیره‌ی تنظیمات" disabled={!dirty || !methodOk || saving} onTap={save} />
      </div>
    </div>
  );
}
