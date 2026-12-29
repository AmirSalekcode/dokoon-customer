import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney, formatNumber, toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi, useAdminSession } from '../auth/session';
import { RiskyActionDialog, type RiskChange } from '../components/RiskyActionDialog';
import { FinalizeDialog } from '../finance/FinalizeDialog';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { commissionSchema, deliveryFormSchema } from '../validation/restaurant';
import { statusBadge } from './RestaurantsPage';
import { SuspendDialog } from './SuspendDialog';
import s from './restaurants.module.css';
import { BRAND } from '@/brand';

type Profile = components['schemas']['AdminRestaurantProfile'];
type Delivery = components['schemas']['AdminRestaurantDelivery'];
type Provider = components['schemas']['DeliveryProvider'];

const TABS = [
  ['info', 'اطلاعات'],
  ['menu', 'منو'],
  ['delivery', 'نوع پیک'],
  ['commission', 'کمیسیون'],
  ['stats', 'آمار'],
] as const;
type Tab = (typeof TABS)[number][0];

const PROVIDER_LABEL: Record<Provider, string> = {
  RESTAURANT: 'پیک خود رستوران',
  LOGHMECHI: `پیک ${BRAND.name}`,
};
const rate = (n: number) => `${toFaDigits(String(n))}٪`;
const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'short',
  timeStyle: 'short',
});

function Kv({ rows }: { rows: readonly (readonly [string, React.ReactNode])[] }) {
  return (
    <dl className={s.kv}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DeliveryTab({ r, d, reload }: { r: Profile; d: Delivery; reload: () => void }) {
  const [provider, setProvider] = useState<Provider>(d.deliveryProvider ?? 'LOGHMECHI');
  const [fee, setFee] = useState(d.ownCourierFee == null ? '' : String(d.ownCourierFee));
  const [radius, setRadius] = useState(d.ownCourierRadiusKm == null ? '' : String(d.ownCourierRadiusKm));
  const [errs, setErrs] = useState<{ fee?: string; radius?: string }>({});
  const [ask, setAsk] = useState<ReturnType<typeof deliveryFormSchema.parse> | null>(null);

  const current = d.deliveryProvider;
  const describe = (p: Provider | null, f: number | null | undefined, km: number | null | undefined) =>
    p === 'RESTAURANT' && f != null && km != null
      ? `${PROVIDER_LABEL[p]} · ${formatMoney(f)} · تا ${toFaDigits(String(km))} کیلومتر`
      : p
        ? PROVIDER_LABEL[p]
        : 'تعیین نشده';

  function submit() {
    const res = deliveryFormSchema.safeParse(
      provider === 'RESTAURANT'
        ? { deliveryProvider: provider, ownCourierFee: fee, ownCourierRadiusKm: radius }
        : { deliveryProvider: provider },
    );
    if (!res.success) {
      const next: typeof errs = {};
      for (const i of res.error.issues) {
        if (i.path[0] === 'ownCourierFee') next.fee ??= i.message;
        else if (i.path[0] === 'ownCourierRadiusKm') next.radius ??= i.message;
      }
      return setErrs(next);
    }
    setErrs({});
    setAsk(res.data);
  }

  const changes: RiskChange[] = ask
    ? [
        {
          label: 'نوع پیک',
          before: describe(current, d.ownCourierFee, d.ownCourierRadiusKm),
          after: describe(
            ask.deliveryProvider,
            ask.deliveryProvider === 'RESTAURANT' ? ask.ownCourierFee : null,
            ask.deliveryProvider === 'RESTAURANT' ? ask.ownCourierRadiusKm : null,
          ),
        },
      ]
    : [];

  return (
    <div className={s.panel}>
      <p className={s.note}>
        تغییر نوع پیک فقط روی سفارش‌های جدید اثر می‌کند؛ سفارش‌های ثبت‌شده با روش تحویل خودشان ادامه می‌دهند.
      </p>
      <fieldset className={s.radios}>
        <legend className={s.note}>نوع پیک</legend>
        {(['LOGHMECHI', 'RESTAURANT'] as const).map((p) => (
          <label key={p} className={s.radio}>
            <input type="radio" name="provider" checked={provider === p} onChange={() => setProvider(p)} />
            {PROVIDER_LABEL[p]}
          </label>
        ))}
      </fieldset>
      {provider === 'RESTAURANT' ? (
        <>
          <TextField
            label="هزینه‌ی ارسال رستوران"
            suffix="تومان"
            numeric
            value={fee}
            onChange={(v) => {
              setFee(v);
              setErrs((e) => ({ ...e, fee: undefined }));
            }}
            error={errs.fee}
          />
          <TextField
            label="محدوده‌ی ارسال"
            suffix="کیلومتر"
            inputMode="decimal"
            ltr
            value={radius}
            onChange={(v) => {
              setRadius(v);
              setErrs((e) => ({ ...e, radius: undefined }));
            }}
            error={errs.radius}
          />
        </>
      ) : (
        <p className={s.note}>پله‌های هزینه‌ی ارسال فقط برای «پیک {BRAND.name}» اعمال می‌شود.</p>
      )}
      <div>
        <Button onClick={submit} disabled={current === provider && provider === 'LOGHMECHI'}>
          ثبت تغییر نوع پیک
        </Button>
      </div>
      <h3>تاریخچه‌ی تغییرها</h3>
      {d.history.length ? (
        <ul className={s.list}>
          {d.history.map((h) => (
            <li key={h.id}>
              {when.format(Date.parse(h.at))} · {h.actor.name} · {h.actionLabel ?? h.action}
              {h.reason ? ` · ${h.reason}` : ''}
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.note}>تغییری ثبت نشده است.</p>
      )}
      {ask ? (
        <RiskyActionDialog
          title={`نوع پیک ${r.name}`}
          text="این تغییر فقط روی سفارش‌های جدید اثر می‌کند."
          changes={changes}
          confirmLabel="ثبت تغییر"
          tone="primary"
          successMessage="نوع پیک تغییر کرد."
          submit={(confirm, key) =>
            adminApi().PUT('/admin/restaurants/{id}/delivery', {
              params: { path: { id: r.id }, header: { 'Idempotency-Key': key } },
              body: { ...ask, ...confirm },
            })
          }
          onDone={() => {
            setAsk(null);
            reload();
          }}
          onClose={() => setAsk(null)}
          onReload={() => {
            setAsk(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

function CommissionTab({ r, reload }: { r: Profile; reload: () => void }) {
  const me = useAdminSession((st) => st.me);
  const own = r.finance.commissionRate;
  const [value, setValue] = useState(own == null ? '' : String(own));
  const [err, setErr] = useState<string>();
  const [ask, setAsk] = useState<{ next: number | null } | null>(null);
  const effective = own ?? r.defaultCommissionRate;

  function submit() {
    const res = commissionSchema.safeParse(value);
    if (!res.success) return setErr(res.error.issues[0].message);
    setErr(undefined);
    setAsk({ next: res.data });
  }
  const show = (n: number | null) => (n == null ? `پیش‌فرض (${rate(r.defaultCommissionRate)})` : rate(n));

  return (
    <div className={s.panel}>
      <Kv
        rows={[
          ['نرخ اعمال‌شده', `${rate(effective)} از مبلغ غذاها`],
          ['نوع', own == null ? 'پیش‌فرض' : 'استثنای این رستوران'],
        ]}
      />
      <p className={s.note}>
        نرخ هر سفارش هنگام ثبت روی همان سفارش ذخیره می‌شود؛ تغییر نرخ سفارش‌های گذشته را عوض نمی‌کند.
      </p>
      {me?.role === 'super' ? (
        <>
          <TextField
            label="درصد کمیسیون استثنا (خالی = پیش‌فرض)"
            suffix="٪"
            inputMode="decimal"
            ltr
            value={value}
            onChange={(v) => {
              setValue(v);
              setErr(undefined);
            }}
            error={err}
          />
          <div>
            <Button onClick={submit}>ثبت کمیسیون</Button>
          </div>
        </>
      ) : (
        <p className={s.note}>فقط سوپر ادمین می‌تواند کمیسیون را تغییر دهد.</p>
      )}
      {ask ? (
        <RiskyActionDialog
          title={`کمیسیون ${r.name}`}
          text="نرخ جدید فقط برای سفارش‌های بعدی اعمال می‌شود."
          changes={[{ label: 'کمیسیون', before: show(own), after: show(ask.next) }]}
          confirmLabel="ثبت کمیسیون"
          tone="primary"
          successMessage="کمیسیون ثبت شد."
          submit={(confirm, key) =>
            adminApi().PUT('/admin/restaurants/{id}/finance-overrides', {
              params: { path: { id: r.id }, header: { 'Idempotency-Key': key } },
              body: { commissionRate: ask.next, debtCap: r.finance.debtCap, ...confirm },
            })
          }
          onDone={() => {
            setAsk(null);
            reload();
          }}
          onClose={() => setAsk(null)}
          onReload={() => {
            setAsk(null);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

/** One restaurant (KAN-223): info, read-only menu, courier type (D-203), commission exception and stats. */
export default function RestaurantProfilePage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [tab, setTab] = useState<Tab>('info');
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'error' | 'offline' | 'missing' }
    | { kind: 'ready'; r: Profile; d: Delivery }
  >({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [suspending, setSuspending] = useState(false);
  const [closing, setClosing] = useState(false);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const ctl = new AbortController();
    (async () => {
      const api = adminApi();
      const path = { id };
      const [p, d] = await Promise.all([
        api.GET('/admin/restaurants/{id}', { params: { path }, signal: ctl.signal }),
        api.GET('/admin/restaurants/{id}/delivery', { params: { path }, signal: ctl.signal }),
      ]);
      if (!p.data || !d.data) throw new Error('profile');
      return { r: p.data, d: d.data };
    })().then(
      (x) => !ctl.signal.aborted && setState({ kind: 'ready', ...x }),
      (e: unknown) => {
        if (ctl.signal.aborted) return;
        if (e instanceof ApiError && e.status === 404) setState({ kind: 'missing' });
        else setState({ kind: isOffline(e) ? 'offline' : 'error' });
      },
    );
    return () => ctl.abort();
  }, [id, attempt]);

  const back = (
    <a
      className={s.link}
      href={pathOf('restaurants')}
      onClick={(e) => {
        e.preventDefault();
        goUrl(pathOf('restaurants'));
      }}
    >
      بازگشت به رستوران‌ها
    </a>
  );
  if (state.kind === 'loading') return <LoadingState variant="list" />;
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>رستورانی با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
        {back}
      </section>
    );
  if (state.kind !== 'ready')
    return (
      <ErrorState
        text={state.kind === 'offline' ? 'به اینترنت وصل نیستید. اتصال را بررسی کنید.' : undefined}
        onRetry={reload}
      />
    );

  const { r, d } = state;
  return (
    <section className={s.page}>
      {back}
      <div className={s.head}>
        <h2>{r.name}</h2>
        {statusBadge(r)}
        {r.cityId ? (
          <Button variant="secondary" onClick={() => setClosing(true)}>
            بستن تسویه
          </Button>
        ) : null}
        <Button variant={r.status === 'ACTIVE' ? 'danger' : 'primary'} onClick={() => setSuspending(true)}>
          {r.status === 'ACTIVE' ? 'تعلیق' : 'فعال‌سازی'}
        </Button>
      </div>
      <div className={s.tabs} role="tablist" aria-label="بخش‌های پروفایل">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`rt-${key}`}
            aria-selected={tab === key}
            aria-controls="rt-panel"
            className={s.tab}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div id="rt-panel" role="tabpanel" aria-labelledby={`rt-${tab}`}>
        {tab === 'info' ? (
          <div className={s.panel}>
            <Kv
              rows={[
                ['مالک', r.owner],
                ['موبایل', <bdi dir="ltr">{r.phone}</bdi>],
                ['شهر', r.cityName],
                ['امتیاز', r.rating == null ? '—' : toFaDigits(String(r.rating))],
                ['شماره‌ی شبا', r.shebaMasked ? <bdi dir="ltr">{r.shebaMasked}</bdi> : '—'],
              ]}
            />
            <p className={s.note}>شماره‌ی شبا و موبایل همیشه پوشانده نمایش داده می‌شود.</p>
          </div>
        ) : null}
        {tab === 'menu' ? (
          <div className={s.panel}>
            <p className={s.note}>منو را خود رستوران ویرایش می‌کند؛ این بخش فقط خواندنی است.</p>
            {r.menu.length ? (
              <Kv rows={r.menu.map((m) => [m.category, `${formatNumber(m.count)} غذا`] as const)} />
            ) : (
              <p className={s.note}>هنوز غذایی ثبت نشده است.</p>
            )}
          </div>
        ) : null}
        {tab === 'delivery' ? <DeliveryTab key={attempt} r={r} d={d} reload={reload} /> : null}
        {tab === 'commission' ? <CommissionTab key={attempt} r={r} reload={reload} /> : null}
        {tab === 'stats' ? (
          <div className={s.panel}>
            <Kv
              rows={[
                ['سفارش ۳۰ روز', formatNumber(r.stats.orders30d)],
                ['فروش ۳۰ روز', formatMoney(r.stats.revenue30d)],
                // D-251: display only; no automatic suspension.
                ['لغو یا رد به تقصیر رستوران، ۳۰ روز', formatNumber(r.faultCancels30d ?? 0)],
                ['امتیاز', r.rating == null ? '—' : toFaDigits(String(r.rating))],
              ]}
            />
          </div>
        ) : null}
      </div>
      {closing && r.cityId ? (
        <FinalizeDialog
          target={{ kind: 'restaurant', id: r.id, cityId: r.cityId, name: r.name }}
          onClose={() => setClosing(false)}
        />
      ) : null}
      {suspending ? (
        <SuspendDialog
          restaurant={r}
          onClose={() => setSuspending(false)}
          onDone={() => {
            setSuspending(false);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
