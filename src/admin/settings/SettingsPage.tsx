import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';
import {
  LIMIT_KEYS,
  parseGeneral,
  parseLimits,
  parsePause,
  type GeneralErrors,
  type GeneralForm,
  type GeneralPayload,
  type LimitKey,
  type LimitsErrors,
  type LimitsForm,
} from '../validation/settings';
import { usePauses } from './pauseStore';

type Limits = components['schemas']['OrderLimits'];
type General = components['schemas']['GeneralSettings'];
type Pause = components['schemas']['CityPause'];

const LIMIT_LABEL: Record<LimitKey, string> = {
  paymentUnknownMin: 'نتیجه‌ی پرداخت نامشخص (درگاه)',
  restaurantMin: 'رستوران پاسخ نداده',
  courierMin: 'پیک پیدا نشده',
  customerMin: 'مشتری در دسترس نیست',
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={m.card}>
      <legend>
        <h3>{title}</h3>
      </legend>
      {children}
    </fieldset>
  );
}

type Pending =
  | { kind: 'limits'; data: Limits }
  | { kind: 'general'; data: GeneralPayload }
  | { kind: 'pause'; city: Pause; paused: boolean; message: string };

const limitsForm = (l: Limits): LimitsForm => ({
  paymentUnknownMin: String(l.paymentUnknownMin),
  restaurantMin: String(l.restaurantMin),
  courierMin: String(l.courierMin),
  customerMin: String(l.customerMin),
});
const generalForm = (g: General): GeneralForm => ({
  brand: g.brand,
  minVersion: g.minVersion,
  terms: g.terms,
  privacy: g.privacy,
  settlementHolder: g.settlementHolder,
  settlementSheba: '',
});

/**
 * «تنظیمات عمومی» (KAN-237, super only): the stuck-order limits KAN-217 uses, general settings (no receiving
 * card number — there is no card-to-card), and «توقف سفارش‌گیری» per city. Every save is a risky action.
 */
export default function SettingsPage() {
  const loadPauses = usePauses((st) => st.load);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [general, setGeneral] = useState<General | null>(null);
  const [pauses, setPauses] = useState<Pause[] | null>(null);
  const [lf, setLf] = useState<LimitsForm | null>(null);
  const [gf, setGf] = useState<GeneralForm | null>(null);
  const [msgs, setMsgs] = useState<Record<string, string>>({});
  const [lErr, setLErr] = useState<LimitsErrors>({});
  const [gErr, setGErr] = useState<GeneralErrors>({});
  const [pErr, setPErr] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    const api = adminApi();
    Promise.all([
      api.GET('/admin/settings/order-limits'),
      api.GET('/admin/settings/general'),
      api.GET('/admin/settings/order-pauses'),
    ]).then(
      ([a, b, c]) => {
        if (!live) return;
        if (!a.data || !b.data || !c.data) return setFailed(true);
        setFailed(false);
        setLimits(a.data);
        setLf(limitsForm(a.data));
        setGeneral(b.data);
        setGf(generalForm(b.data));
        setPauses(c.data.items);
        setMsgs(Object.fromEntries(c.data.items.map((x) => [x.cityId, x.message])));
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!limits || !general || !pauses || !lf || !gf) return <LoadingState variant="list" rows={4} />;
  const close = () => setPending(null);
  const done = () => {
    close();
    reload();
    void loadPauses();
  };
  const g = (patch: Partial<GeneralForm>) => setGf({ ...gf, ...patch });

  return (
    <section className={s.page}>
      <p className={s.sub}>فقط سوپر ادمین. هر ذخیره دلیل و رمز عبور می‌خواهد و در گزارش فعالیت ثبت می‌شود.</p>

      <Block title="سقف گیرکردن سفارش (دقیقه)">
        <p className={s.sub}>بعد از این مدت در هر مرحله، سفارش در «سفارش‌های زنده» گیرکرده حساب می‌شود.</p>
        {LIMIT_KEYS.map((k) => (
          <TextField
            key={k}
            label={LIMIT_LABEL[k]}
            ltr
            numeric
            maxDigits={3}
            suffix="دقیقه"
            value={lf[k]}
            onChange={(v) => setLf({ ...lf, [k]: v })}
            error={lErr[k]}
          />
        ))}
        <Button
          onClick={() => {
            const r = parseLimits(lf);
            if (!r.ok) return setLErr(r.errors);
            setLErr({});
            setPending({ kind: 'limits', data: r.data });
          }}
        >
          ذخیره‌ی سقف‌ها
        </Button>
      </Block>

      <Block title="تنظیمات عمومی">
        <TextField label="نام برند" value={gf.brand} onChange={(v) => g({ brand: v })} error={gErr.brand} />
        <TextField
          label="حداقل نسخه‌ی مجاز اپ"
          ltr
          value={gf.minVersion}
          onChange={(v) => g({ minVersion: v })}
          error={gErr.minVersion}
          hint="نسخه‌های پایین‌تر مجبور به به‌روزرسانی می‌شوند."
        />
        <TextField
          label="به‌نام (حساب تسویه‌ی دکون)"
          value={gf.settlementHolder}
          onChange={(v) => g({ settlementHolder: v })}
          error={gErr.settlementHolder}
        />
        <TextField
          label="شماره‌ی شبای جدید"
          ltr
          value={gf.settlementSheba}
          onChange={(v) => g({ settlementSheba: v })}
          error={gErr.settlementSheba}
          hint={`شبای فعلی: ${general.settlementShebaMasked}. فقط برای تغییر پر کنید؛ خالی = بدون تغییر. پول درگاه به این حساب می‌نشیند.`}
        />
        <TextField
          label="قوانین و مقررات"
          rows={5}
          value={gf.terms}
          onChange={(v) => g({ terms: v })}
          error={gErr.terms}
        />
        <TextField
          label="حریم خصوصی"
          rows={5}
          value={gf.privacy}
          onChange={(v) => g({ privacy: v })}
          error={gErr.privacy}
        />
        <Button
          onClick={() => {
            const r = parseGeneral(gf);
            if (!r.ok) return setGErr(r.errors);
            setGErr({});
            setPending({ kind: 'general', data: r.data });
          }}
        >
          ذخیره‌ی تنظیمات
        </Button>
      </Block>

      <Block title="توقف سفارش‌گیری هر شهر">
        <p className={s.sub}>
          وقتی روشن باشد مشتری‌های آن شهر پیام زیر را می‌بینند و سفارش جدید ثبت نمی‌شود؛ سفارش‌های در جریان
          ادامه می‌یابد. تا وقتی روشن است، نواری بالای پنل نشان داده می‌شود.
        </p>
        {pauses.map((c) => (
          <div key={c.cityId} className={m.row}>
            <strong>{c.cityName}</strong>
            <Badge text={c.paused ? 'متوقف' : 'در حال سفارش‌گیری'} tone={c.paused ? 'red' : 'green'} />
            <TextField
              label={`پیام به مشتری — ${c.cityName}`}
              value={msgs[c.cityId] ?? ''}
              maxLength={200}
              onChange={(v) => setMsgs({ ...msgs, [c.cityId]: v })}
              error={pErr[c.cityId]}
            />
            <Button
              variant={c.paused ? 'secondary' : 'primary'}
              aria-label={`${c.paused ? 'ادامه‌ی سفارش‌گیری' : 'توقف سفارش‌گیری'} ${c.cityName}`}
              onClick={() => {
                const message = msgs[c.cityId] ?? '';
                const r = parsePause(!c.paused, message);
                if (!r.ok) return setPErr({ ...pErr, [c.cityId]: r.error });
                setPErr({ ...pErr, [c.cityId]: '' });
                setPending({ kind: 'pause', city: c, paused: !c.paused, message });
              }}
            >
              {c.paused ? 'ادامه‌ی سفارش‌گیری' : 'توقف سفارش‌گیری'}
            </Button>
          </div>
        ))}
      </Block>

      {pending?.kind === 'limits' ? (
        <RiskyActionDialog
          title="ذخیره‌ی سقف گیرکردن سفارش"
          text="این سقف‌ها برای همه‌ی شهرها اعمال می‌شود."
          changes={LIMIT_KEYS.map((k) => ({
            label: LIMIT_LABEL[k],
            before: `${toFaDigits(limits[k])} دقیقه`,
            after: `${toFaDigits(pending.data[k])} دقیقه`,
          }))}
          confirmLabel="ذخیره"
          tone="primary"
          successMessage="سقف‌ها ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/settings/order-limits', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...pending.data, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'general' ? (
        <RiskyActionDialog
          title="ذخیره‌ی تنظیمات عمومی"
          text={
            pending.data.settlementSheba
              ? 'شبای حساب تسویه تغییر می‌کند؛ پول درگاه به حساب تازه می‌نشیند.'
              : 'تغییرات در همه‌ی اپ‌ها و سایت اعمال می‌شود.'
          }
          changes={[
            { label: 'نام برند', before: general.brand, after: pending.data.brand },
            { label: 'حداقل نسخه', before: general.minVersion, after: pending.data.minVersion },
            {
              label: 'شبای حساب تسویه',
              before: general.settlementShebaMasked,
              after: pending.data.settlementSheba ? 'شبای جدید' : 'بدون تغییر',
            },
          ]}
          confirmLabel="ذخیره"
          tone="primary"
          successMessage="تنظیمات ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/settings/general', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...pending.data, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'pause' ? (
        <RiskyActionDialog
          title={`${pending.paused ? 'توقف' : 'ادامه‌ی'} سفارش‌گیری ${pending.city.cityName}`}
          text={
            pending.paused
              ? 'مشتری‌های این شهر سفارش جدید ثبت نمی‌کنند؛ سفارش‌های در جریان ادامه می‌یابد.'
              : 'سفارش‌گیری در این شهر دوباره شروع می‌شود.'
          }
          changes={[
            {
              label: 'وضعیت',
              before: pending.city.paused ? 'متوقف' : 'در حال سفارش‌گیری',
              after: pending.paused ? 'متوقف' : 'در حال سفارش‌گیری',
            },
            ...(pending.paused
              ? [{ label: 'پیام به مشتری', before: '—', after: pending.message.trim() }]
              : []),
          ]}
          confirmLabel={pending.paused ? 'توقف سفارش‌گیری' : 'ادامه‌ی سفارش‌گیری'}
          tone={pending.paused ? 'danger' : 'primary'}
          successMessage="وضعیت سفارش‌گیری عوض شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/settings/order-pauses/{cityId}', {
              params: { path: { cityId: pending.city.cityId }, header: { 'Idempotency-Key': key } },
              body: { paused: pending.paused, message: pending.message.trim(), ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}
    </section>
  );
}
