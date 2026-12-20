import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatNumber, toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { RiskyActionDialog, type RiskChange, type RiskResult } from '../components/RiskyActionDialog';
import s from '../restaurants/restaurants.module.css';
import type { RiskConfirm } from '../validation/risk';
import type { GatewayValues } from '../validation/gateway';
import { GatewayFormDialog } from './GatewayFormDialog';
import f from './finance.module.css';

type Gateway = components['schemas']['Gateway'];
type List = components['schemas']['GatewayList'];

const STATUS: Record<Gateway['status'], { text: string; tone: 'ink' | 'red' }> = {
  ACTIVE: { text: 'فعال', tone: 'ink' },
  TEST: { text: 'آزمایشی', tone: 'red' },
  OFF: { text: 'غیرفعال', tone: 'red' },
};

type Ask =
  | { kind: 'form'; gateway: Gateway | null }
  | { kind: 'save'; gateway: Gateway | null; values: GatewayValues }
  | { kind: 'status'; gateway: Gateway; next: 'ACTIVE' | 'OFF' }
  | { kind: 'default'; gateway: Gateway }
  | { kind: 'archive'; gateway: Gateway };

/**
 * «درگاه‌های پرداخت» (KAN-230, super only): a gateway is created as TEST, can only be activated after a passing
 * «تست اتصال», there is always one active default, and a gateway with payments or refunds in flight cannot be
 * archived. Keys are write-only. The client mirrors the guards; the server's 409 has the last word.
 */
export default function GatewaysPage() {
  const [data, setData] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/gateways')
      .then(
        ({ data: d }) => {
          if (!live) return;
          setFailed(!d);
          if (d) setData(d);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!data) return <LoadingState variant="list" rows={3} />;

  const active = data.items.filter((g) => g.status === 'ACTIVE');
  async function test(g: Gateway) {
    setTesting(g.id);
    try {
      const { data: r } = await adminApi().POST('/admin/gateways/{id}/test', {
        params: { path: { id: g.id } },
      });
      if (r?.ok) toast(`اتصال برقرار است (${formatNumber(r.latencyMs ?? 0)} میلی‌ثانیه).`, 'success');
      else toast(r?.message ?? 'اتصال برقرار نشد.', 'error');
      reload();
    } catch {
      toast('تست انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setTesting(null);
    }
  }
  const done = () => {
    setAsk(null);
    reload();
  };
  const close = () => setAsk(null);
  const dialog = (
    title: string,
    text: string,
    changes: RiskChange[],
    confirmLabel: string,
    successMessage: string,
    submit: (c: RiskConfirm, key: string) => Promise<RiskResult>,
    tone: 'danger' | 'primary' = 'primary',
  ) => (
    <RiskyActionDialog
      title={title}
      text={text}
      changes={changes}
      confirmLabel={confirmLabel}
      tone={tone}
      successMessage={successMessage}
      submit={submit}
      onDone={done}
      onClose={close}
      onReload={done}
    />
  );

  let risky = null;
  if (ask?.kind === 'save') {
    const { gateway: g, values: v } = ask;
    const changes: RiskChange[] = g
      ? [
          ...(g.name !== v.name ? [{ label: 'نام', before: g.name, after: v.name }] : []),
          ...(g.feePercent !== v.feePercent
            ? [
                {
                  label: 'کارمزد',
                  before: `${toFaDigits(g.feePercent)}٪`,
                  after: `${toFaDigits(v.feePercent)}٪`,
                },
              ]
            : []),
          ...(v.merchantId
            ? [{ label: 'شناسه‌ی پذیرنده', before: g.merchantMasked, after: 'مقدار تازه' }]
            : []),
          ...(v.secret
            ? [{ label: 'کلید خصوصی', before: '••••', after: 'کلید تازه (دیگر نمایش داده نمی‌شود)' }]
            : []),
        ]
      : [
          { label: 'درگاه', before: '—', after: `${v.name} · آزمایشی` },
          { label: 'کارمزد', before: '—', after: `${toFaDigits(v.feePercent)}٪` },
        ];
    risky = g
      ? dialog(
          `ویرایش ${g.name}`,
          'اگر شناسه یا کلید عوض شود، دوباره «تست اتصال» لازم است.',
          changes,
          'ثبت ویرایش',
          'درگاه ویرایش شد.',
          (c, key) =>
            adminApi().PUT('/admin/gateways/{id}', {
              params: { path: { id: g.id }, header: { 'Idempotency-Key': key } },
              body: {
                name: v.name,
                feePercent: v.feePercent,
                merchantId: v.merchantId,
                secret: v.secret,
                ...c,
              },
            }),
        )
      : dialog(
          'ساخت درگاه',
          'درگاه ابتدا آزمایشی ساخته می‌شود و بعد از «تست اتصال» قابل فعال‌سازی است.',
          changes,
          'ساخت درگاه',
          'درگاه ساخته شد؛ تست اتصال بزنید.',
          (c, key) =>
            adminApi().POST('/admin/gateways', {
              params: { header: { 'Idempotency-Key': key } },
              body: {
                name: v.name,
                provider: v.provider,
                merchantId: v.merchantId ?? '',
                secret: v.secret ?? '',
                feePercent: v.feePercent,
                ...c,
              },
            }),
        );
  } else if (ask?.kind === 'status') {
    const { gateway: g, next } = ask;
    risky = dialog(
      `${next === 'ACTIVE' ? 'فعال‌سازی' : 'غیرفعال‌سازی'} ${g.name}`,
      next === 'ACTIVE'
        ? 'درگاه برای پرداخت مشتری‌ها آماده می‌شود.'
        : 'مشتری‌ها دیگر با این درگاه پرداخت نمی‌کنند. پرداخت‌های در جریان تا نتیجه دنبال می‌شوند.',
      [{ label: 'وضعیت', before: STATUS[g.status].text, after: STATUS[next].text }],
      next === 'ACTIVE' ? 'فعال‌سازی' : 'غیرفعال‌سازی',
      'وضعیت درگاه عوض شد.',
      (c, key) =>
        adminApi().POST('/admin/gateways/{id}/status', {
          params: { path: { id: g.id }, header: { 'Idempotency-Key': key } },
          body: { status: next, ...c },
        }),
      next === 'ACTIVE' ? 'primary' : 'danger',
    );
  } else if (ask?.kind === 'default') {
    const g = ask.gateway;
    const old = data.items.find((x) => x.isDefault);
    risky = dialog(
      `پیش‌فرض کردن ${g.name}`,
      'پرداخت‌های جدید از این درگاه انجام می‌شود؛ پرداخت‌های قبلی و بازپرداخت‌هایشان با درگاه خودشان ادامه می‌یابد.',
      [{ label: 'درگاه پیش‌فرض', before: old?.name ?? '—', after: g.name }],
      'پیش‌فرض شود',
      'درگاه پیش‌فرض عوض شد.',
      (c, key) =>
        adminApi().POST('/admin/gateways/{id}/default', {
          params: { path: { id: g.id }, header: { 'Idempotency-Key': key } },
          body: c,
        }),
    );
  } else if (ask?.kind === 'archive') {
    const g = ask.gateway;
    risky = dialog(
      `بایگانی ${g.name}`,
      'از فهرست خارج می‌شود؛ تاریخچه‌ی پرداخت‌ها و گزارش‌ها می‌ماند.',
      [{ label: 'وضعیت', before: STATUS[g.status].text, after: 'بایگانی' }],
      'بایگانی',
      'درگاه بایگانی شد.',
      (c, key) =>
        adminApi().POST('/admin/gateways/{id}/archive', {
          params: { path: { id: g.id }, header: { 'Idempotency-Key': key } },
          body: c,
        }),
      'danger',
    );
  }

  return (
    <section className={s.page}>
      <div className={f.row}>
        <p className={s.sub}>
          همیشه باید یک درگاه فعال و پیش‌فرض داشته باشیم. بازپرداخت هر پرداخت از درگاه خودِ همان پرداخت انجام
          می‌شود؛ پس درگاهی که پرداخت یا بازپرداخت در جریان دارد بایگانی نمی‌شود.
        </p>
        <Button onClick={() => setAsk({ kind: 'form', gateway: null })}>درگاه جدید</Button>
      </div>
      <div className={f.scroll}>
        <table className={f.report} aria-label="درگاه‌های پرداخت">
          <thead>
            <tr>
              <th>درگاه</th>
              <th>ارائه‌دهنده</th>
              <th>شناسه‌ی پذیرنده</th>
              <th>وضعیت</th>
              <th className={f.num}>کارمزد</th>
              <th className={f.num}>در جریان</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((g) => {
              const lastActive = g.status === 'ACTIVE' && (g.isDefault || active.length < 2);
              return (
                <tr key={g.id}>
                  <td>
                    <strong>{g.name}</strong>
                    {g.isDefault ? ' (پیش‌فرض)' : ''}
                  </td>
                  <td>{g.providerLabel ?? g.provider}</td>
                  <td>
                    <bdi dir="ltr">{g.merchantMasked}</bdi>
                  </td>
                  <td>
                    <Badge text={STATUS[g.status].text} tone={STATUS[g.status].tone} />
                  </td>
                  <td className={f.num}>{toFaDigits(g.feePercent)}٪</td>
                  <td className={f.num}>{formatNumber(g.inFlight)}</td>
                  <td>
                    <div className={f.copies}>
                      <Button
                        variant="secondary"
                        aria-label={`تست اتصال ${g.name}`}
                        loading={testing === g.id}
                        onClick={() => void test(g)}
                      >
                        تست اتصال
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={`ویرایش ${g.name}`}
                        onClick={() => setAsk({ kind: 'form', gateway: g })}
                      >
                        ویرایش
                      </Button>
                      {g.status === 'ACTIVE' && !g.isDefault ? (
                        <Button
                          variant="ghost"
                          aria-label={`پیش‌فرض کردن ${g.name}`}
                          onClick={() => setAsk({ kind: 'default', gateway: g })}
                        >
                          پیش‌فرض کن
                        </Button>
                      ) : null}
                      {g.status === 'ACTIVE' ? (
                        <Button
                          variant="ghost"
                          aria-label={`غیرفعال کردن ${g.name}`}
                          disabled={lastActive}
                          title={lastActive ? 'همیشه باید یک درگاه فعال و پیش‌فرض داشته باشیم.' : undefined}
                          onClick={() => setAsk({ kind: 'status', gateway: g, next: 'OFF' })}
                        >
                          غیرفعال
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          aria-label={`فعال کردن ${g.name}`}
                          disabled={!g.tested}
                          title={!g.tested ? 'اول «تست اتصال» باید موفق باشد.' : undefined}
                          onClick={() => setAsk({ kind: 'status', gateway: g, next: 'ACTIVE' })}
                        >
                          فعال
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        aria-label={`بایگانی ${g.name}`}
                        disabled={g.isDefault}
                        onClick={() => setAsk({ kind: 'archive', gateway: g })}
                      >
                        بایگانی
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {ask?.kind === 'form' ? (
        <GatewayFormDialog
          gateway={ask.gateway}
          providers={data.providers}
          onClose={close}
          onSubmit={(values) => setAsk({ kind: 'save', gateway: ask.gateway, values })}
        />
      ) : null}
      {risky}
    </section>
  );
}
