import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { formatMoney } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import { exportList, ExportError } from '../export/exportList';
import s from '../restaurants/restaurants.module.css';
import { DataTable, type Column, type ListFilter } from '../table/DataTable';
import type { ListQuery, ListQueryConfig } from '../table/listQuery';
import { useListData, useListQuery } from '../table/useList';
import { FinanceTabs } from './FinanceTabs';
import { PayoutAccountDialog, type PayoutTarget } from './PayoutAccountDialog';
import f from './finance.module.css';
import { BRAND } from '@/brand';

type Row = components['schemas']['Settlement'];
type Kind = Row['kind'];

export const SETTLEMENTS_QUERY: ListQueryConfig = { filters: { status: ['PENDING', 'DEBTOR', 'PAID'] } };

const loader = (kind: Kind, cityId: string | undefined) =>
  async function load(q: ListQuery, signal: AbortSignal) {
    const status = q.filters.status as Row['status'] | undefined;
    const { data } = await adminApi().GET('/admin/settlements', {
      params: {
        query: {
          kind,
          cityId,
          status: status || undefined,
          q: q.q || undefined,
          page: q.page,
          pageSize: q.size,
        },
      },
      signal,
    });
    if (!data) throw new Error('settlements');
    return { items: data.items, total: data.total };
  };

const STATUS_TEXT: Record<Row['status'], string> = {
  PENDING: 'در انتظار واریز',
  DEBTOR: 'بدهکار',
  PAID: 'واریز شد',
};
/** A large payout confirmed by one super admin waits for another one (D-260). */
const halfApproved = (r: Partial<Row>) =>
  r.status === 'PENDING' && !!r.requiresSecondApproval && !!r.firstApprovedAt;
export const statusBadge = (r: Pick<Row, 'status'> & Partial<Row>) => (
  <Badge
    text={halfApproved(r) ? 'منتظر تأیید نفر دوم' : STATUS_TEXT[r.status]}
    tone={r.status === 'DEBTOR' ? 'red' : 'ink'}
  />
);
/** Whose bank account a row is paid to; null when the server did not say. */
function payee(r: Row): PayoutTarget | null {
  if (r.kind === 'RESTAURANT')
    return r.restaurantId ? { kind: 'restaurants', id: r.restaurantId, name: r.name } : null;
  return r.beneficiaryId
    ? { kind: r.isFleet ? 'fleets' : 'couriers', id: r.beneficiaryId, name: r.name }
    : null;
}

const money = (key: string, label: string): Column<Row> => ({
  key,
  label,
  format: 'money',
  mobile: 'secondary',
  numeric: true,
});

const COMMON_TAIL: readonly Column<Row>[] = [
  {
    key: 'net',
    label: 'خالص',
    mobile: 'secondary',
    numeric: true,
    render: (r) => (
      <>
        {formatMoney(r.net)}
        {r.status === 'DEBTOR' ? (
          <span className={f.carry}>انتقال به تسویه‌ی بعد: {formatMoney(r.carried ?? 0)}</span>
        ) : null}
      </>
    ),
  },
  { key: 'status', label: 'وضعیت', mobile: 'secondary', render: statusBadge },
  { key: 'shebaMasked', label: 'شبا', format: 'raw', mobile: 'secondary' },
  { key: 'holderName', label: 'صاحب حساب', mobile: 'secondary' },
  { key: 'bank', label: 'بانک', mobile: 'secondary' },
];
const COLUMNS: Record<Kind, readonly Column<Row>[]> = {
  RESTAURANT: [
    { key: 'name', label: 'رستوران', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
    { key: 'period', label: 'دوره', mobile: 'secondary' },
    money('onlineSales', 'فروش آنلاین'),
    money('cashSales', 'فروش نقدی'),
    money('commission', 'کمیسیون غذا'),
    money('courierCommission', 'کمیسیون پیک رستوران'),
    money('loghmechiCourierFee', `هزینه‌ی پیک ${BRAND.name}`),
    money('ownDiscount', 'تخفیف رستوران'),
    money('cashHeld', 'نقد نزد رستوران'),
    money('previousBalance', 'مانده‌ی قبلی'),
    money('debtOffset', 'کسر بدهی'),
    money('reversedAmount', 'اصلاحیه‌ی لغو سفارش'),
    ...COMMON_TAIL,
  ],
  COURIER: [
    { key: 'name', label: 'پیک', mobile: 'primary', render: (r) => <strong>{r.name}</strong> },
    { key: 'period', label: 'دوره', mobile: 'secondary' },
    money('earned', 'درآمد (پس از کمیسیون)'),
    money('courierCommission', 'کمیسیون پیک'),
    money('cashInHand', 'نقد نزد پیک'),
    money('previousBalance', 'مانده‌ی قبلی'),
    ...COMMON_TAIL,
  ],
};

function filtersFor(kind: Kind): readonly ListFilter[] {
  return [
    {
      key: 'status',
      label: 'وضعیت',
      options: [
        { value: 'PENDING', label: 'در انتظار واریز' },
        ...(kind === 'RESTAURANT' ? [{ value: 'DEBTOR', label: 'رستوران‌های بدهکار' }] : []),
        { value: 'PAID', label: 'واریز شده' },
      ],
    },
  ];
}

type Field = 'SHEBA' | 'HOLDER' | 'AMOUNT';
const COPY_LABEL: Record<Field, string> = { SHEBA: 'شبا', HOLDER: 'نام صاحب حساب', AMOUNT: 'مبلغ' };

/**
 * «تسویه‌ی رستوران‌ها / پیک‌ها» (KAN-228): server numbers only (nothing is added up here), Sheba masked in the
 * table and copied whole only through the audited `/copy` call, payout recorded by the risky dialog. A debtor
 * restaurant (net < 0) has no payout button at all.
 */
export default function SettlementsPage({ kind }: { kind: Kind }) {
  const cityId = useAdminCity((st) => st.cityId);
  return <Settlements key={`${kind}-${cityId ?? ''}`} kind={kind} />;
}

function Settlements({ kind }: { kind: Kind }) {
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [query, setQuery] = useListQuery(SETTLEMENTS_QUERY);
  const city = cityQuery(me, cityId).cityId;
  const { status, rows, total, retry } = useListData(loader(kind, city), query);
  const [pay, setPay] = useState<Row | null>(null);
  const [check, setCheck] = useState<PayoutTarget | null>(null);
  const [exporting, setExporting] = useState(false);
  const restaurant = kind === 'RESTAURANT';

  const copy = async (r: Row, field: Field) => {
    try {
      const { data } = await adminApi().POST('/admin/settlements/{id}/copy', {
        params: { path: { id: r.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: { field },
      });
      if (!data) throw new Error('copy');
      await navigator.clipboard.writeText(data.value);
      toast(`${COPY_LABEL[field]} کپی شد و در گزارش فعالیت ثبت شد.`, 'success');
    } catch {
      toast('کپی انجام نشد؛ دوباره تلاش کنید.', 'error');
    }
  };
  const doExport = async () => {
    setExporting(true);
    try {
      await exportList({
        list: restaurant ? 'settlements-restaurant' : 'settlements-courier',
        q: query.q || undefined,
        filters: query.filters.status ? { status: query.filters.status } : {},
      });
      toast('فایل اکسل آماده شد و در گزارش فعالیت ثبت شد.', 'success');
    } catch (e) {
      toast(e instanceof ExportError ? e.message : 'ساخت فایل انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className={s.page}>
      {restaurant ? <FinanceTabs current="settlements" /> : null}
      <p className={s.sub}>
        همه‌ی مبلغ‌ها همان است که سرور حساب کرده؛ پنل چیزی جمع یا کم نمی‌کند.
        {restaurant
          ? ' کمیسیونِ سفارش نقدیِ نزد رستوران بدهی است و از تسویه‌ی بعد کسر می‌شود؛ رستوران بدهکار دکمه‌ی واریز ندارد.'
          : ` فقط نقدِ سفارش‌های پیک ${BRAND.name} به حساب پیک می‌آید.`}
      </p>
      <DataTable
        label={restaurant ? 'تسویه‌ی رستوران‌ها' : 'تسویه‌ی پیک‌ها'}
        columns={COLUMNS[kind]}
        rows={rows}
        total={total}
        status={status}
        rowKey={(r) => r.id}
        query={query}
        onQuery={setQuery}
        onRetry={retry}
        searchPlaceholder={restaurant ? 'نام رستوران' : 'نام پیک'}
        filters={filtersFor(kind)}
        toolbar={
          <Button variant="secondary" onClick={doExport} disabled={exporting}>
            {exporting ? 'در حال ساخت فایل…' : 'خروجی اکسل'}
          </Button>
        }
        empty={{ title: 'تسویه‌ای نیست', text: 'فیلتر یا جست‌وجو را تغییر دهید.' }}
        actions={(r) => (
          <div className={f.copies}>
            {me?.role === 'super' && r.bankCopyBlockedReason && r.status !== 'PAID' && payee(r) ? (
              <Button
                variant="secondary"
                aria-label={`بررسی شبا ${r.name}`}
                onClick={() => setCheck(payee(r))}
              >
                بررسی شبا
              </Button>
            ) : null}
            {(['SHEBA', 'HOLDER', 'AMOUNT'] as const).map((field) => (
              <Button
                key={field}
                variant="ghost"
                disabled={field !== 'AMOUNT' && !!r.bankCopyBlockedReason}
                aria-label={`کپی ${COPY_LABEL[field]} ${r.name}`}
                onClick={() => void copy(r, field)}
              >
                {`کپی ${COPY_LABEL[field]}`}
              </Button>
            ))}
            {r.status === 'PENDING' ? (
              <Button aria-label={`ثبت واریز ${r.name}`} onClick={() => setPay(r)}>
                {halfApproved(r) ? 'تأیید نفر دوم' : 'ثبت واریز'}
              </Button>
            ) : null}
          </div>
        )}
      />
      {pay ? (
        <RiskyActionDialog
          title={`ثبت واریز · ${pay.name}`}
          text={
            pay.requiresSecondApproval
              ? 'این مبلغ بزرگ است و دو سوپر ادمین باید آن را تأیید کنند؛ بعد از تأیید دوم، تغییرناپذیر است.'
              : 'فقط ثبتِ واریزی است که بیرون از پنل انجام داده‌اید؛ بعد از ثبت، تغییرناپذیر است.'
          }
          changes={[
            { label: 'وضعیت', before: STATUS_TEXT.PENDING, after: STATUS_TEXT.PAID },
            { label: 'مبلغ واریز', before: '—', after: formatMoney(pay.net) },
          ]}
          confirmLabel="ثبت واریز"
          tone="primary"
          successMessage={(data) =>
            halfApproved((data ?? {}) as Partial<Row>)
              ? 'تأیید شما ثبت شد؛ یک سوپر ادمین دیگر هم باید تأیید کند.'
              : 'واریز ثبت شد.'
          }
          submit={(confirm, key) =>
            adminApi().POST('/admin/settlements/{id}/payout', {
              params: { path: { id: pay.id }, header: { 'Idempotency-Key': key } },
              body: confirm,
            })
          }
          onDone={() => {
            setPay(null);
            retry();
          }}
          onClose={() => setPay(null)}
          onReload={() => {
            setPay(null);
            retry();
          }}
        />
      ) : null}
      {check ? (
        <PayoutAccountDialog
          target={check}
          onClose={() => setCheck(null)}
          onDone={() => {
            setCheck(null);
            retry();
          }}
        />
      ) : null}
    </section>
  );
}
