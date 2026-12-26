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
  parseDispatch,
  parseFaultPercent,
  parseGeneral,
  parseLimits,
  parsePause,
  type DispatchErrors,
  type DispatchForm,
  type DispatchPayload,
  type GeneralErrors,
  type GeneralForm,
  type GeneralPayload,
  type LimitKey,
  type LimitsErrors,
  type LimitsForm,
} from '../validation/settings';
import { usePauses } from './pauseStore';
import { BRAND } from '@/brand';

type Limits = components['schemas']['OrderLimits'];
type General = components['schemas']['GeneralSettings'];
type Pause = components['schemas']['CityPause'];
type Dispatch = components['schemas']['DispatchSettings'];
type FaultCosts = components['schemas']['FaultCostSettings'];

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
  | { kind: 'dispatch'; data: DispatchPayload }
  | { kind: 'fault'; percent: number | null }
  | { kind: 'pause'; city: Pause; paused: boolean; message: string };

const limitsForm = (l: Limits): LimitsForm => ({
  paymentUnknownMin: String(l.paymentUnknownMin),
  restaurantMin: String(l.restaurantMin),
  courierMin: String(l.courierMin),
  customerMin: String(l.customerMin),
});
const dispatchForm = (d: Dispatch): DispatchForm => ({
  leadMinutes: String(d.leadMinutes),
  waves: d.waves.map((w) => ({
    radiusKm: w.radiusKm === null ? '' : String(w.radiusKm),
    seconds: String(w.seconds),
  })),
  repeatSeconds: String(d.repeatSeconds),
});
const waveText = (w: { radiusKm: number | null; seconds: number }) =>
  `${w.radiusKm === null ? 'کل شهر' : `${toFaDigits(w.radiusKm)} کیلومتر`}، ${toFaDigits(w.seconds)} ثانیه`;
const percentText = (p: number | null, def: number) =>
  p === null ? `نرخ کمیسیون رستوران (پیش‌فرض ${toFaDigits(def)}٪)` : `${toFaDigits(p)}٪ از کل سفارش`;
const generalForm = (g: General): GeneralForm => ({
  brand: g.brand,
  minVersion: g.minVersion,
  terms: g.terms,
  privacy: g.privacy,
  partnerTerms: g.partnerTerms ?? '',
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
  const [dispatch, setDispatch] = useState<Dispatch | null>(null);
  const [fault, setFault] = useState<FaultCosts | null>(null);
  const [df, setDf] = useState<DispatchForm | null>(null);
  const [dErr, setDErr] = useState<DispatchErrors>({});
  const [ff, setFf] = useState('');
  const [fErr, setFErr] = useState('');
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
      api.GET('/admin/settings/dispatch'),
      api.GET('/admin/settings/fault-costs'),
    ]).then(
      ([a, b, c, d, e]) => {
        if (!live) return;
        if (!a.data || !b.data || !c.data || !d.data || !e.data) return setFailed(true);
        setDispatch(d.data);
        setDf(dispatchForm(d.data));
        setFault(e.data);
        setFf(e.data.faultCancelFeePercent === null ? '' : String(e.data.faultCancelFeePercent));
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
  if (!limits || !general || !pauses || !lf || !gf || !dispatch || !df || !fault)
    return <LoadingState variant="list" rows={4} />;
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

      <Block title={`جست‌وجوی پیک ${BRAND.name}`}>
        <p className={s.sub}>
          پیشنهاد سفارش اول به پیک‌های نزدیک رستوران می‌رود؛ اگر کسی نپذیرفت شعاع بزرگ‌تر و بعد کل شهر. بعد از
          آخرین موج، کل شهر هر چند ثانیه دوباره پیشنهاد می‌گیرد. پایان آخرین موج همان «پیک پیدا نشد» است.
        </p>
        <TextField
          label="شروع جست‌وجو پیش از آماده شدن غذا"
          ltr
          numeric
          maxDigits={2}
          suffix="دقیقه"
          value={df.leadMinutes}
          onChange={(v) => setDf({ ...df, leadMinutes: v })}
          error={dErr.leadMinutes}
          hint="هر کدام زودتر: «آماده» زدن رستوران، یا زمان آماده شدن منهای این مقدار."
        />
        {df.waves.map((w, i) => (
          <div key={i} className={m.row}>
            <strong>موج {toFaDigits(i + 1)}</strong>
            <TextField
              label={`شعاع موج ${toFaDigits(i + 1)} (خالی = کل شهر)`}
              ltr
              numeric
              maxDigits={3}
              suffix="کیلومتر"
              value={w.radiusKm}
              onChange={(v) =>
                setDf({ ...df, waves: df.waves.map((x, j) => (j === i ? { ...x, radiusKm: v } : x)) })
              }
              error={dErr[`wave-${i}-radius`]}
            />
            <TextField
              label={`مدت موج ${toFaDigits(i + 1)}`}
              ltr
              numeric
              maxDigits={3}
              suffix="ثانیه"
              value={w.seconds}
              onChange={(v) =>
                setDf({ ...df, waves: df.waves.map((x, j) => (j === i ? { ...x, seconds: v } : x)) })
              }
              error={dErr[`wave-${i}-seconds`]}
            />
            <Button
              variant="ghost"
              aria-label={`حذف موج ${toFaDigits(i + 1)}`}
              onClick={() => setDf({ ...df, waves: df.waves.filter((_, j) => j !== i) })}
            >
              حذف
            </Button>
          </div>
        ))}
        {dErr.waves ? (
          <p role="alert" className={s.sub}>
            {dErr.waves}
          </p>
        ) : null}
        <Button
          variant="secondary"
          onClick={() => setDf({ ...df, waves: [...df.waves, { radiusKm: '', seconds: '60' }] })}
        >
          موج تازه
        </Button>
        <TextField
          label="تکرار کل شهر بعد از آخرین موج"
          ltr
          numeric
          maxDigits={3}
          suffix="ثانیه"
          value={df.repeatSeconds}
          onChange={(v) => setDf({ ...df, repeatSeconds: v })}
          error={dErr.repeatSeconds}
        />
        <Button
          onClick={() => {
            const r = parseDispatch(df);
            if (!r.ok) return setDErr(r.errors);
            setDErr({});
            setPending({ kind: 'dispatch', data: r.data });
          }}
        >
          ذخیره‌ی جست‌وجوی پیک
        </Button>
      </Block>

      <Block title="هزینه‌ی لغو به تقصیر رستوران">
        <p className={s.sub}>
          وقتی سفارش به تقصیر رستوران رد یا لغو شود، کارمزد درگاه و این درصد از کل سفارش از تسویه‌ی بعدی
          رستوران کم می‌شود. خالی = همان نرخ کمیسیون هر رستوران (پیش‌فرض {toFaDigits(fault.defaultPercent)}٪).
        </p>
        <TextField
          label="درصد هزینه‌ی لغو (خالی = نرخ کمیسیون)"
          ltr
          numeric
          maxDigits={5}
          suffix="درصد"
          value={ff}
          onChange={setFf}
          error={fErr}
        />
        <Button
          onClick={() => {
            const r = parseFaultPercent(ff);
            if (!r.ok) return setFErr(r.error);
            setFErr('');
            setPending({ kind: 'fault', percent: r.data });
          }}
        >
          ذخیره‌ی هزینه‌ی لغو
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
          label={`به‌نام (حساب تسویه‌ی ${BRAND.name})`}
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
          label="قوانین همکاری رستوران‌ها"
          rows={6}
          value={gf.partnerTerms}
          onChange={(v) => g({ partnerTerms: v })}
          error={gErr.partnerTerms}
          hint={`نسخه‌ی فعلی: ${general.partnerTermsVersion ?? '—'}. با هر تغییر متن، نسخه بالا می‌رود و رستوران‌ها پیش از ادامه‌ی کار دوباره می‌پذیرند. متن باید صریح بگوید: انتخاب و به‌روز نگه‌داشتن روش ارسال با رستوران است؛ مابه‌التفاوت پیک ${BRAND.name} و هزینه‌های لغو به تقصیر رستوران از تسویه کم می‌شود.`}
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

      {pending?.kind === 'dispatch' ? (
        <RiskyActionDialog
          title="ذخیره‌ی جست‌وجوی پیک"
          text="از سفارش‌های بعدی با این موج‌ها پیک پیدا می‌شود؛ سفارش‌های در جریان مسیر خود را ادامه می‌دهند."
          changes={[
            {
              label: 'شروع پیش از آماده شدن',
              before: `${toFaDigits(dispatch.leadMinutes)} دقیقه`,
              after: `${toFaDigits(pending.data.leadMinutes)} دقیقه`,
            },
            {
              label: 'موج‌ها',
              before: dispatch.waves.map(waveText).join(' | '),
              after: pending.data.waves.map(waveText).join(' | '),
            },
            {
              label: 'تکرار کل شهر',
              before: `${toFaDigits(dispatch.repeatSeconds)} ثانیه`,
              after: `${toFaDigits(pending.data.repeatSeconds)} ثانیه`,
            },
          ]}
          confirmLabel="ذخیره"
          tone="primary"
          successMessage="جست‌وجوی پیک ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/settings/dispatch', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...pending.data, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'fault' ? (
        <RiskyActionDialog
          title="ذخیره‌ی هزینه‌ی لغو به تقصیر رستوران"
          text="از لغوها و ردهای بعدی به تقصیر رستوران اعمال می‌شود."
          changes={[
            {
              label: 'هزینه‌ی لغو',
              before: percentText(fault.faultCancelFeePercent, fault.defaultPercent),
              after: percentText(pending.percent, fault.defaultPercent),
            },
          ]}
          confirmLabel="ذخیره"
          tone="primary"
          successMessage="هزینه‌ی لغو ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/settings/fault-costs', {
              params: { header: { 'Idempotency-Key': key } },
              body: { faultCancelFeePercent: pending.percent, ...c },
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
              label: 'قوانین همکاری رستوران‌ها',
              before: `نسخه‌ی ${general.partnerTermsVersion ?? '—'}`,
              after:
                pending.data.partnerTerms === (general.partnerTerms ?? '')
                  ? 'بدون تغییر'
                  : 'متن تازه (نسخه‌ی تازه)',
            },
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
