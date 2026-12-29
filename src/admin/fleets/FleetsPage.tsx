import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import { isValidPhone, normalizePhone } from '@/lib/validation';
import type { components } from '../api/schema';
import { adminApi, useAdminSession } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import { FinalizeDialog } from '../finance/FinalizeDialog';
import { PayoutAccountDialog, type PayoutTarget } from '../finance/PayoutAccountDialog';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';
import { COURIER_RATE_MSG, parseCourierRate } from '../validation/finance';

type Fleet = components['schemas']['AdminFleet'];
type Input = components['schemas']['AdminFleetInput'];
type City = { id: string; name: string };
const TYPE = { motor_team: 'گروه موتوری', taxi: 'تاکسی' } as const;

function NewFleetDialog(props: {
  cities: readonly City[];
  onSubmit: (input: Input) => void;
  onClose: () => void;
}) {
  const { cities, onSubmit, onClose } = props;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState<Input['type']>('motor_team');
  const [cityId, setCity] = useState(cities.length === 1 ? cities[0].id : '');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const managerPhone = normalizePhone(phone);
    if (name.trim().length < 2) return setError('نام ناوگان را بنویسید.');
    if (!isValidPhone(managerPhone)) return setError('شماره‌ی موبایل مدیر درست نیست.');
    if (!cityId) return setError('شهر را انتخاب کنید.');
    onSubmit({ name: name.trim(), type, cityId, managerPhone });
  };
  return (
    <AdminDialog title="ناوگان جدید" onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <p className={d.text}>
          مدیر ناوگان با همین شماره در اپ پیک وارد می‌شود و پیک‌های خودش را اضافه می‌کند.
        </p>
        <TextField label="نام ناوگان" value={name} onChange={setName} />
        <TextField label="شماره‌ی موبایل مدیر" ltr numeric maxDigits={11} value={phone} onChange={setPhone} />
        <label>
          نوع
          <select value={type} onChange={(e) => setType(e.target.value as Input['type'])}>
            <option value="motor_team">{TYPE.motor_team}</option>
            <option value="taxi">{TYPE.taxi}</option>
          </select>
        </label>
        <label>
          شهر
          <select value={cityId} onChange={(e) => setCity(e.target.value)}>
            <option value="">انتخاب کنید</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {error ? (
          <span className={d.er} role="alert">
            {error}
          </span>
        ) : null}
        <div className={d.actions}>
          <Button variant="ghost" type="button" onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit">ادامه</Button>
        </div>
      </form>
    </AdminDialog>
  );
}

const rateText = (n: number | null | undefined) =>
  n == null ? 'نرخ مشترک پیک‌ها' : `${toFaDigits(String(n))}٪`;

/** Own courier commission of one fleet (D-258); empty = back to the shared rate. */
function RateDialog(props: { fleet: Fleet; onSubmit: (rate: number | null) => void; onClose: () => void }) {
  const [value, setValue] = useState(
    props.fleet.commissionRate == null ? '' : String(props.fleet.commissionRate),
  );
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() === '') return props.onSubmit(null);
    const rate = parseCourierRate(value);
    if (rate === null) return setError(COURIER_RATE_MSG);
    props.onSubmit(rate);
  };
  return (
    <AdminDialog title={`کمیسیون ${props.fleet.name}`} onClose={props.onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <p className={d.text}>این درصد از هزینه‌ی ارسالِ سفارش‌های همین ناوگان کم می‌شود.</p>
        <TextField
          label="کمیسیون ناوگان (خالی = نرخ مشترک)"
          suffix="٪"
          inputMode="decimal"
          ltr
          value={value}
          onChange={(v) => {
            setValue(v);
            setError('');
          }}
          error={error || undefined}
        />
        <div className={d.actions}>
          <Button variant="ghost" type="button" onClick={props.onClose}>
            انصراف
          </Button>
          <Button type="submit">ادامه</Button>
        </div>
      </form>
    </AdminDialog>
  );
}

/** «ناوگان‌ها» (D-257): create a fleet with its manager, suspend / restore it. Drivers are the manager's. */
export default function FleetsPage() {
  const me = useAdminSession((st) => st.me);
  const [items, setItems] = useState<Fleet[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [cities, setCities] = useState<City[]>(me?.city ? [me.city] : []);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState(false);
  const [create, setCreate] = useState<Input | null>(null);
  const [target, setTarget] = useState<Fleet | null>(null);
  const [rateOf, setRateOf] = useState<Fleet | null>(null);
  const [rate, setRate] = useState<{ fleet: Fleet; next: number | null } | null>(null);
  const [bank, setBank] = useState<PayoutTarget | null>(null);
  const [closing, setClosing] = useState<Fleet | null>(null);
  const isSuper = me?.role === 'super';

  const load = useCallback(async (cursor?: string) => {
    try {
      const { data } = await adminApi().GET('/admin/fleets', { params: { query: { limit: 50, cursor } } });
      setFailed(!data);
      if (!data) return;
      setItems((old) => (cursor && old ? [...old, ...data.items] : data.items));
      setNext(data.nextCursor ?? null);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the page
    void load();
  }, [load]);
  useEffect(() => {
    // The city list is super-only; a city admin has one city, from the session.
    if (!isSuper) return;
    let live = true;
    adminApi()
      .GET('/admin/cities')
      .then(
        ({ data }) => live && data && setCities(data),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [isSuper]);

  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!items) return <LoadingState variant="list" rows={3} />;
  const cityName = (id: string) => cities.find((c) => c.id === id)?.name ?? '—';
  const done = () => {
    setCreate(null);
    setTarget(null);
    setRate(null);
    setBank(null);
    void load();
  };
  return (
    <section className={s.page}>
      <div className={m.row}>
        <p className={s.sub}>هر ناوگان یک مدیر دارد که پیک‌هایش را خودش اضافه می‌کند.</p>
        <Button onClick={() => setForm(true)}>ناوگان جدید</Button>
      </div>
      {items.length === 0 ? (
        <EmptyState title="هنوز ناوگانی ثبت نشده" level={2} />
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="ناوگان‌ها">
            <thead>
              <tr>
                <th>نام</th>
                <th>نوع</th>
                <th>شهر</th>
                <th>کمیسیون</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((f) => (
                <tr key={f.id}>
                  <td>
                    <strong>{f.name}</strong>
                  </td>
                  <td>{TYPE[f.type]}</td>
                  <td>{cityName(f.cityId)}</td>
                  <td>{rateText(f.commissionRate)}</td>
                  <td>
                    <Badge text={f.active ? 'فعال' : 'معلق'} tone={f.active ? 'ink' : 'red'} />
                  </td>
                  <td>
                    <Button
                      variant="ghost"
                      aria-label={`${f.active ? 'تعلیق' : 'فعال‌سازی'} ${f.name}`}
                      onClick={() => setTarget(f)}
                    >
                      {f.active ? 'تعلیق' : 'فعال‌سازی'}
                    </Button>
                    <Button variant="ghost" aria-label={`بستن تسویه ${f.name}`} onClick={() => setClosing(f)}>
                      بستن تسویه
                    </Button>
                    {isSuper ? (
                      <>
                        <Button variant="ghost" aria-label={`کمیسیون ${f.name}`} onClick={() => setRateOf(f)}>
                          کمیسیون
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`شبای ${f.name}`}
                          onClick={() => setBank({ kind: 'fleets', id: f.id, name: f.name })}
                        >
                          شبا
                        </Button>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next ? (
        <Button variant="secondary" onClick={() => void load(next)}>
          نمایش بیشتر
        </Button>
      ) : null}
      {form ? (
        <NewFleetDialog
          cities={cities}
          onClose={() => setForm(false)}
          onSubmit={(input) => {
            setForm(false);
            setCreate(input);
          }}
        />
      ) : null}
      {create ? (
        <RiskyActionDialog
          title={`ساخت ناوگان ${create.name}`}
          changes={[
            { label: 'نام', before: '—', after: create.name },
            { label: 'نوع', before: '—', after: TYPE[create.type] },
            { label: 'شهر', before: '—', after: cityName(create.cityId) },
          ]}
          confirmLabel="ساخت ناوگان"
          tone="primary"
          successMessage="ناوگان ساخته شد؛ مدیر با شماره‌ی خودش وارد اپ پیک می‌شود."
          submit={(c, key) =>
            adminApi().POST('/admin/fleets', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...create, ...c },
            })
          }
          onDone={done}
          onClose={() => setCreate(null)}
          onReload={done}
        />
      ) : null}
      {rateOf ? (
        <RateDialog
          fleet={rateOf}
          onClose={() => setRateOf(null)}
          onSubmit={(value) => {
            setRate({ fleet: rateOf, next: value });
            setRateOf(null);
          }}
        />
      ) : null}
      {rate ? (
        <RiskyActionDialog
          title={`کمیسیون ${rate.fleet.name}`}
          text="نرخ جدید فقط برای سفارش‌های بعدی اعمال می‌شود."
          changes={[
            { label: 'کمیسیون', before: rateText(rate.fleet.commissionRate), after: rateText(rate.next) },
          ]}
          confirmLabel="ثبت کمیسیون"
          tone="primary"
          successMessage="کمیسیون ناوگان ثبت شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/fleets/{id}/commission', {
              params: { path: { id: rate.fleet.id }, header: { 'Idempotency-Key': key } },
              body: { commissionRate: rate.next, ...c },
            })
          }
          onDone={done}
          onClose={() => setRate(null)}
          onReload={done}
        />
      ) : null}
      {closing ? (
        <FinalizeDialog
          target={{ kind: 'fleet', id: closing.id, cityId: closing.cityId, name: closing.name }}
          onClose={() => setClosing(null)}
        />
      ) : null}
      {bank ? <PayoutAccountDialog target={bank} onClose={() => setBank(null)} onDone={done} /> : null}
      {target ? (
        <RiskyActionDialog
          title={`${target.active ? 'تعلیق' : 'فعال‌سازی'} ${target.name}`}
          text={
            target.active
              ? 'تا رفع تعلیق، پیک‌های این ناوگان سفارش نمی‌گیرند و مدیر نمی‌تواند پیک اضافه کند.'
              : 'پیک‌های این ناوگان دوباره می‌توانند سفارش بگیرند.'
          }
          changes={[
            {
              label: 'وضعیت',
              before: target.active ? 'فعال' : 'معلق',
              after: target.active ? 'معلق' : 'فعال',
            },
          ]}
          confirmLabel={target.active ? 'تعلیق ناوگان' : 'فعال‌سازی ناوگان'}
          tone={target.active ? 'danger' : 'primary'}
          successMessage={target.active ? 'ناوگان معلق شد.' : 'ناوگان فعال شد.'}
          submit={(c, key) =>
            adminApi().PUT('/admin/fleets/{id}/suspension', {
              params: { path: { id: target.id }, header: { 'Idempotency-Key': key } },
              body: { suspended: target.active, ...c },
            })
          }
          onDone={done}
          onClose={() => setTarget(null)}
          onReload={done}
        />
      ) : null}
    </section>
  );
}
