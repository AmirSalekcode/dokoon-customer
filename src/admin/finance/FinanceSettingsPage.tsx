import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import { tehranIsoDay } from '@/lib/jalali';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { RiskyActionDialog, type RiskChange } from '../components/RiskyActionDialog';
import { exportList, ExportError } from '../export/exportList';
import { METHOD_LABEL, type DeliveryMethod } from '../orders/method';
import { checkRange, DateRangePicker, type DateRange } from '../pickers/DateRangePicker';
import s from '../restaurants/restaurants.module.css';
import { goUrl, pathOf } from '../router/router';
import { DataTable, type Column } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import {
  formFrom,
  MAX_TIERS,
  parseFinanceForm,
  type FinanceErrors,
  type FinanceForm,
  type FinanceSettings,
} from '../validation/finance';
import f from './finance.module.css';
import { BRAND } from '@/brand';

type Override = components['schemas']['FinanceOverrideRow'];
type Report = components['schemas']['CommissionReport'];

const pct = (n: number) => `${toFaDigits(String(n))}٪`;
const cap = (n: number | null | undefined) => (n == null ? 'بدون سقف' : formatMoney(n));
const tiersText = (t: FinanceSettings['courierFeeTiers']) =>
  t?.length
    ? t
        .map(
          (x) =>
            `${x.upToKm == null ? 'بیشتر' : `تا ${formatNumber(x.upToKm)} کیلومتر`}: ${formatMoney(x.fee)}`,
        )
        .join(' · ')
    : '—';

/** The lines of the before/after summary: only what changed, formatted from the typed values. */
function changesOf(a: FinanceSettings, b: FinanceSettings): RiskChange[] {
  const own = (x: FinanceSettings) =>
    x.ownCourierLimits
      ? `${formatMoney(x.ownCourierLimits.maxFee)} · ${formatNumber(x.ownCourierLimits.maxRadiusKm)} کیلومتر`
      : 'بدون سقف';
  const lines: [string, string, string][] = [
    ['کمیسیون غذا (از مبلغ غذاها)', pct(a.defaultCommissionRate), pct(b.defaultCommissionRate)],
    [
      'کمیسیون پیک (از هزینه‌ی ارسال)',
      pct(a.courierCommissionRate ?? 0),
      pct(b.courierCommissionRate ?? a.courierCommissionRate ?? 0),
    ],
    ['سقف بدهی پیش‌فرض', cap(a.defaultDebtCap), cap(b.defaultDebtCap)],
    ['درصد هشدار سقف', pct(a.debtWarnPercent), pct(b.debtWarnPercent)],
    ['محدودیت پیک رستوران', own(a), own(b)],
    [`هزینه‌ی پیک ${BRAND.name}`, tiersText(a.courierFeeTiers), tiersText(b.courierFeeTiers)],
  ];
  return lines.filter(([, x, y]) => x !== y).map(([label, before, after]) => ({ label, before, after }));
}

function GlobalSettings() {
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [saved, setSaved] = useState<FinanceSettings | null>(null);
  const [form, setForm] = useState<FinanceForm | null>(null);
  const [errors, setErrors] = useState<FinanceErrors>({});
  const [ask, setAsk] = useState<FinanceSettings | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/settings/finance')
      .then(
        ({ data }) => {
          if (!live) return;
          if (!data) return setState('error');
          setSaved(data);
          setForm(formFrom(data));
          setState('ready');
        },
        () => live && setState('error'),
      );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (state === 'loading') return <LoadingState variant="list" rows={3} />;
  if (state === 'error' || !saved || !form) return <ErrorState onRetry={() => setAttempt((n) => n + 1)} />;

  const set = (patch: Partial<FinanceForm>) => {
    setForm({ ...form, ...patch });
    setErrors({});
  };
  const setTier = (i: number, patch: Partial<FinanceForm['tiers'][number]>) =>
    set({ tiers: form.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  const submit = () => {
    const r = parseFinanceForm(form);
    if (!r.ok) return setErrors(r.errors);
    if (!changesOf(saved, r.data).length) return toast('تغییری برای ثبت نیست.', 'info');
    setAsk(r.data);
  };

  return (
    <div className={f.block}>
      <h3>تنظیمات پیش‌فرض</h3>
      <p className={f.note}>
        دو کمیسیون جدا داریم: کمیسیون غذا فقط روی مبلغ غذاها و کمیسیون پیک فقط روی هزینه‌ی ارسال. نرخ پیک برای
        همه‌ی پیک‌ها یکی است، مگر ناوگانی که نرخ جدا دارد. تغییر فقط برای سفارش‌های بعدی اعمال می‌شود؛
        سفارش‌های گذشته نرخ ذخیره‌شده‌ی خود را نگه می‌دارند.
      </p>
      <div className={f.grid}>
        <TextField
          label="کمیسیون غذا"
          suffix="٪"
          inputMode="decimal"
          ltr
          value={form.rate}
          onChange={(v) => set({ rate: v })}
          error={errors.rate}
        />
        <TextField
          label="کمیسیون پیک"
          suffix="٪"
          inputMode="decimal"
          ltr
          value={form.courierRate}
          onChange={(v) => set({ courierRate: v })}
          error={errors.courierRate}
        />
        <TextField
          label="سقف بدهی پیش‌فرض (خالی = بدون سقف)"
          suffix="تومان"
          inputMode="numeric"
          ltr
          value={form.debtCap}
          onChange={(v) => set({ debtCap: v })}
          error={errors.debtCap}
        />
        <TextField
          label="درصد هشدار سقف بدهی"
          suffix="٪"
          inputMode="numeric"
          ltr
          value={form.warn}
          onChange={(v) => set({ warn: v })}
          error={errors.warn}
        />
      </div>
      <h3>پیک رستوران</h3>
      <div className={f.grid}>
        <TextField
          label="سقف مجاز هزینه‌ی ارسال"
          suffix="تومان"
          inputMode="numeric"
          ltr
          value={form.ownMaxFee}
          onChange={(v) => set({ ownMaxFee: v })}
          error={errors.own}
        />
        <TextField
          label="سقف مجاز محدوده"
          suffix="کیلومتر"
          inputMode="decimal"
          ltr
          value={form.ownMaxRadiusKm}
          onChange={(v) => set({ ownMaxRadiusKm: v })}
        />
      </div>
      <h3>هزینه‌ی ارسال پیک {BRAND.name}</h3>
      <p className={f.note}>
        پله‌های هزینه‌ی ارسال فقط برای سفارش‌های «پیک {BRAND.name}» اعمال می‌شود؛ حضوری و پیک رستوران از آن‌ها
        استفاده نمی‌کنند. پله‌ی آخر کیلومتر ندارد (بیشتر از پله‌ی قبل).
      </p>
      {form.tiers.map((t, i) => (
        <div key={i} className={f.tier}>
          <TextField
            label={`پله‌ی ${toFaDigits(i + 1)} · تا کیلومتر`}
            inputMode="decimal"
            ltr
            value={t.upToKm}
            onChange={(v) => setTier(i, { upToKm: v })}
          />
          <TextField
            label={`پله‌ی ${toFaDigits(i + 1)} · هزینه`}
            suffix="تومان"
            inputMode="numeric"
            ltr
            value={t.fee}
            onChange={(v) => setTier(i, { fee: v })}
          />
          <Button
            variant="ghost"
            aria-label={`حذف پله‌ی ${toFaDigits(i + 1)}`}
            onClick={() => set({ tiers: form.tiers.filter((_, j) => j !== i) })}
          >
            حذف
          </Button>
        </div>
      ))}
      {errors.tiers ? (
        <p className={f.err} role="alert">
          {errors.tiers}
        </p>
      ) : null}
      <div className={f.row}>
        <Button
          variant="secondary"
          disabled={form.tiers.length >= MAX_TIERS}
          onClick={() => set({ tiers: [...form.tiers, { upToKm: '', fee: '' }] })}
        >
          افزودن پله
        </Button>
        <Button onClick={submit}>ثبت تنظیمات</Button>
      </div>
      {ask ? (
        <RiskyActionDialog
          title="ثبت تنظیمات مالی"
          text="مقدارهای جدید فقط برای سفارش‌های بعدی اعمال می‌شود."
          changes={changesOf(saved, ask)}
          confirmLabel="ثبت تنظیمات مالی"
          tone="primary"
          successMessage="تنظیمات مالی ثبت شد."
          submit={(confirm, key) =>
            adminApi().PUT('/admin/settings/finance', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...ask, ...confirm },
            })
          }
          onDone={() => {
            setAsk(null);
            setAttempt((n) => n + 1);
          }}
          onClose={() => setAsk(null)}
          onReload={() => {
            setAsk(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
    </div>
  );
}

const OVERRIDES_QUERY: ListQueryConfig = {};
const OVERRIDE_COLUMNS: readonly Column<Override>[] = [
  { key: 'name', label: 'رستوران', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
  {
    key: 'commissionRate',
    label: 'کمیسیون استثنا',
    mobile: 'secondary',
    render: (r) => (r.commissionRate == null ? 'پیش‌فرض' : pct(r.commissionRate)),
  },
  {
    key: 'debtCap',
    label: 'سقف بدهی استثنا',
    mobile: 'secondary',
    render: (r) => (r.debtCap == null ? 'پیش‌فرض' : formatMoney(r.debtCap)),
  },
];

function Overrides() {
  const [query, setQuery] = useListQuery(OVERRIDES_QUERY);
  const load = async (q: ListQuery, signal: AbortSignal) => {
    const { data } = await adminApi().GET('/admin/finance-overrides', {
      params: { query: { q: q.q || undefined, page: q.page, pageSize: q.size } },
      signal,
    });
    if (!data) throw new Error('overrides');
    return { items: data.items, total: data.total };
  };
  const { status, rows, total, retry } = useListData(load, query);
  return (
    <div className={f.block}>
      <h3>استثناهای رستوران‌ها</h3>
      <p className={f.note}>رستوران‌های دارای نرخ یا سقفِ جدا؛ ویرایش هر کدام در پروفایل خود رستوران است.</p>
      <DataTable
        label="استثناهای مالی رستوران‌ها"
        columns={OVERRIDE_COLUMNS}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.restaurantId}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder="نام رستوران"
        empty={{ title: 'استثنایی ثبت نشده', text: 'همه‌ی رستوران‌ها از مقدار پیش‌فرض پیروی می‌کنند.' }}
        actions={(r) => (
          <Button
            variant="secondary"
            aria-label={`پروفایل ${r.name}`}
            onClick={() => goUrl(pathOf('restaurant', { id: r.restaurantId }))}
          >
            پروفایل
          </Button>
        )}
      />
    </div>
  );
}

const DAY = 86_400_000;
const methodOf = (r: Report['rows'][number]): DeliveryMethod =>
  r.fulfillmentType === 'PICKUP' ? 'PICKUP' : (r.deliveryProvider ?? 'LOGHMECHI');

function CommissionReport() {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [range, setRange] = useState<DateRange>(() => {
    const now = Date.now();
    return { from: tehranIsoDay(now - 29 * DAY), to: tehranIsoDay(now) };
  });
  const [result, setResult] = useState<{ key: string; data: Report | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [exporting, setExporting] = useState(false);
  const bad = checkRange(range);

  const key = `${range.from}|${range.to}|${cityId ?? ''}|${attempt}`;
  useEffect(() => {
    if (bad || !range.from || !range.to) return;
    let live = true;
    adminApi()
      .GET('/admin/reports/commission', {
        params: { query: { ...cityQuery(me, cityId), from: range.from, to: range.to } },
      })
      .then(
        ({ data: d }) => live && setResult({ key, data: d ?? null }),
        () => live && setResult({ key, data: null }),
      );
    return () => {
      live = false;
    };
  }, [range, bad, me, cityId, key]);
  const current = result?.key === key ? result : null;
  const state = current ? (current.data ? 'ready' : 'error') : 'loading';
  const data = current?.data ?? null;

  const doExport = useCallback(async () => {
    setExporting(true);
    try {
      await exportList({ list: 'commission', filters: { from: range.from, to: range.to } });
      toast('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.', 'success');
    } catch (e) {
      toast(e instanceof ExportError ? e.message : 'ساخت فایل انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setExporting(false);
    }
  }, [range]);

  return (
    <div className={f.block}>
      <h3>گزارش کمیسیون به تفکیک روش تحویل</h3>
      <DateRangePicker label="بازه‌ی گزارش" value={range} onChange={setRange} />
      {bad ? (
        <p className={f.err} role="alert">
          {bad}
        </p>
      ) : state === 'loading' ? (
        <LoadingState variant="list" rows={3} />
      ) : state === 'error' || !data ? (
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <div className={f.scroll}>
          <table className={f.report} aria-label="گزارش کمیسیون">
            <thead>
              <tr>
                <th>روش تحویل</th>
                <th className={f.num}>سفارش</th>
                <th className={f.num}>جمع کل</th>
                <th className={f.num}>کمیسیون غذا</th>
                <th className={f.num}>کمیسیون پیک رستوران</th>
                <th className={f.num}>هزینه‌ی پیک {BRAND.name}</th>
                <th className={f.num}>اصلاح بازگشت وجه</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={methodOf(r)}>
                  <td>{METHOD_LABEL[methodOf(r)]}</td>
                  <td className={f.num}>{formatNumber(r.orders)}</td>
                  <td className={f.num}>{formatMoney(r.grossTotal)}</td>
                  <td className={f.num}>{formatMoney(r.commission)}</td>
                  <td className={f.num}>{formatMoney(r.courierCommission ?? 0)}</td>
                  <td className={f.num}>{formatMoney(r.loghmechiCourierFees ?? 0)}</td>
                  <td className={f.num}>{formatMoney(r.refundAdjustments ?? 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>جمع</th>
                <th className={f.num}>{formatNumber(data.total.orders ?? 0)}</th>
                <th className={f.num}>{formatMoney(data.total.grossTotal ?? 0)}</th>
                <th className={f.num}>{formatMoney(data.total.commission ?? 0)}</th>
                <th className={f.num}>{formatMoney(data.total.courierCommission ?? 0)}</th>
                <th />
                <th />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <div>
        <Button variant="secondary" onClick={doExport} disabled={exporting || !!bad}>
          {exporting ? 'در حال ساخت فایل…' : 'خروجی اکسل'}
        </Button>
      </div>
    </div>
  );
}

/** «کمیسیون و هزینه‌ی ارسال» (KAN-229): global values (super), restaurant exceptions (super) and the commission report. */
export default function FinanceSettingsPage() {
  const role = useAdminSession((st) => st.me?.role);
  return (
    <section className={s.page}>
      <p className={s.sub}>
        همه‌ی مبلغ‌ها را سرور حساب می‌کند و روی خود سفارش ذخیره می‌شود؛ پنل فقط نشان می‌دهد.
      </p>
      {role === 'super' ? (
        <>
          <GlobalSettings />
          <Overrides />
        </>
      ) : null}
      <CommissionReport />
    </section>
  );
}
