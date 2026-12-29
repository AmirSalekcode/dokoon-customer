import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import { tehranIsoDay } from '@/lib/jalali';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { OrderLink } from '../orders/OrderLink';
import s from '../restaurants/restaurants.module.css';
import { CODE_STATUS, codeStatus, type CodeValues } from '../validation/discountCode';
import { DiscountCodeFormDialog } from './DiscountCodeFormDialog';
import { jalaliDayText } from './dayText';
import m from './marketing.module.css';
import { BRAND } from '@/brand';

type Code = components['schemas']['DiscountCode'];
type Usage = components['schemas']['DiscountUsagePage'];
const PAGE_SIZE = 20;
type KindFilter = '' | 'CAMPAIGN' | 'PERSONAL_REFUND';

const valueText = (c: Code) => (c.type === 'PERCENT' ? `${toFaDigits(c.value)}٪` : `${formatMoney(c.value)}`);

function UsageDialog({ code, onClose }: { code: Code; onClose: () => void }) {
  const [data, setData] = useState<Usage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/discount-codes/{id}/usage', { params: { path: { id: code.id } } })
      .then(
        ({ data: u }) => live && (u ? setData(u) : setFailed(true)),
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [code.id]);
  return (
    <AdminDialog title={`گزارش مصرف ${code.code}`} onClose={onClose}>
      {failed ? <p role="alert">گزارش بارگذاری نشد.</p> : null}
      {!data && !failed ? <p role="status">در حال بارگذاری…</p> : null}
      {data && data.items.length === 0 ? <p>هنوز استفاده‌ای ثبت نشده است.</p> : null}
      {data && data.items.length > 0 ? (
        <div className={m.scroll}>
          <table className={m.table} aria-label="مصرف کد">
            <thead>
              <tr>
                <th>سفارش</th>
                <th>مشتری</th>
                <th>تخفیف</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.orderId}>
                  <td>
                    <OrderLink id={u.orderId} label={`سفارش ${u.orderNumber}`}>
                      {toFaDigits(u.orderNumber)}
                    </OrderLink>
                  </td>
                  <td>
                    <bdi dir="ltr">{u.customerMasked}</bdi>
                  </td>
                  <td>{formatMoney(u.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className={d.actions}>
        <Button variant="secondary" onClick={onClose}>
          بستن
        </Button>
      </div>
    </AdminDialog>
  );
}

/**
 * «کدهای تخفیف» (KAN-233): campaign codes made here (payer Dokoon or a restaurant) plus the read-only personal
 * refund codes of cash orders (D-218). A code's status comes from the fields the server sends.
 */
export default function DiscountCodesPage({ today: todayProp }: { today?: string }) {
  const [today] = useState(() => todayProp ?? tehranIsoDay(Date.now()));
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [kind, setKind] = useState<KindFilter>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<components['schemas']['DiscountCodePage'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [restaurants, setRestaurants] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState(false);
  const [usage, setUsage] = useState<Code | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/discount-codes', {
        params: {
          query: { ...cityQuery(me, cityId), ...(kind ? { kind } : {}), page, pageSize: PAGE_SIZE },
        },
      })
      .then(
        ({ data: r }) => {
          if (!live) return;
          setFailed(!r);
          if (r) setData(r);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [attempt, me, cityId, kind, page]);

  async function openForm() {
    setFailure('');
    setForm(true);
    const { data: r } = await adminApi().GET('/admin/restaurants', {
      params: { query: { ...cityQuery(me, cityId), pageSize: 100 } },
    });
    if (r) setRestaurants(r.items.map((x) => ({ id: x.id, name: x.name })));
  }

  async function create(v: CodeValues) {
    setSaving(true);
    setFailure('');
    try {
      const r = await adminApi().POST('/admin/discount-codes', {
        params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: v,
      });
      if (!r.data) {
        setFailure(
          r.response?.status === 409
            ? 'این کد قبلاً ساخته شده است؛ کد دیگری بنویسید.'
            : 'ذخیره نشد؛ اطلاعات را بررسی کنید.',
        );
        return;
      }
      setForm(false);
      toast('کد ساخته شد.', 'success');
      reload();
    } catch {
      setFailure('ذخیره نشد؛ اطلاعات را بررسی کنید.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(c: Code) {
    setBusy(c.id);
    try {
      const r = await adminApi().POST('/admin/discount-codes/{id}/status', {
        params: { path: { id: c.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: { enabled: !c.enabled },
      });
      if (!r.data) throw new Error('status');
      toast(c.enabled ? 'کد غیرفعال شد.' : 'کد فعال شد.', 'success');
    } catch {
      toast('وضعیت کد عوض نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setBusy(null);
      reload();
    }
  }

  if (failed) return <ErrorState onRetry={reload} />;
  if (!data) return <LoadingState variant="list" rows={3} />;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  return (
    <section className={s.page}>
      <div className={m.row}>
        <p className={s.sub}>
          هر کد مشخص می‌کند تخفیف از حساب {BRAND.name} است یا از سهم یک رستوران. کد {BRAND.name}: رستوران سهم
          کامل را می‌گیرد. کد رستوران: تخفیف از سهم همان رستوران کم می‌شود.
        </p>
        <Button onClick={() => void openForm()}>کد جدید</Button>
      </div>
      <label>
        نمایش
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as KindFilter);
            setPage(1);
          }}
        >
          <option value="">همه‌ی کدها</option>
          <option value="CAMPAIGN">کدهای کمپین</option>
          <option value="PERSONAL_REFUND">کد شخصی بازپرداخت</option>
        </select>
      </label>
      {data.items.length === 0 ? (
        <p className={m.empty}>کدی پیدا نشد.</p>
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="کدهای تخفیف">
            <thead>
              <tr>
                <th>کد</th>
                <th>تخفیف از حساب</th>
                <th>مقدار</th>
                <th>سقف · حداقل سفارش</th>
                <th>مصرف</th>
                <th>انقضا</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => {
                const st = codeStatus(c, today);
                return (
                  <tr key={c.id}>
                    <td>
                      <bdi dir="ltr">
                        <strong>{c.code}</strong>
                      </bdi>
                      {c.personal ? (
                        <small className={m.sum}>
                          <br />
                          شخصی · {c.personal.customerName} · سفارش{' '}
                          <OrderLink id={c.personal.orderId} label={`سفارش ${c.personal.orderNumber}`}>
                            {toFaDigits(c.personal.orderNumber)}
                          </OrderLink>{' '}
                          · {c.personal.createdBy}
                        </small>
                      ) : null}
                    </td>
                    <td>{c.payer === 'LOGHMECHI' ? BRAND.name : `رستوران: ${c.restaurant?.name ?? ''}`}</td>
                    <td>{valueText(c)}</td>
                    <td>
                      {c.cap ? formatMoney(c.cap) : 'بدون سقف'} ·{' '}
                      {c.minOrder ? formatMoney(c.minOrder) : 'ندارد'}
                    </td>
                    <td>
                      {formatNumber(c.used)} از {formatNumber(c.usageLimit)}
                    </td>
                    <td>{jalaliDayText(c.expiresDay)}</td>
                    <td>
                      <Badge text={CODE_STATUS[st].text} tone={CODE_STATUS[st].tone} />
                    </td>
                    <td>
                      <div className={m.actions}>
                        <Button variant="ghost" aria-label={`مصرف ${c.code}`} onClick={() => setUsage(c)}>
                          گزارش مصرف
                        </Button>
                        {c.kind === 'CAMPAIGN' && st !== 'expired' ? (
                          <Button
                            variant="ghost"
                            aria-label={`${c.enabled ? 'غیرفعال کردن' : 'فعال کردن'} ${c.code}`}
                            loading={busy === c.id}
                            onClick={() => void toggle(c)}
                          >
                            {c.enabled ? 'غیرفعال' : 'فعال'}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className={m.actions}>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            قبلی
          </Button>
          <span className={m.sum}>
            صفحه‌ی {formatNumber(page)} از {formatNumber(pages)}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            بعدی
          </Button>
        </div>
      ) : null}
      {form ? (
        <DiscountCodeFormDialog
          today={today}
          restaurants={restaurants}
          saving={saving}
          failure={failure}
          onSubmit={(v) => void create(v)}
          onClose={() => setForm(false)}
        />
      ) : null}
      {usage ? <UsageDialog code={usage} onClose={() => setUsage(null)} /> : null}
    </section>
  );
}
