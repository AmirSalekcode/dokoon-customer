import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { SegTabs } from '@/components/library/SegTabs';
import { ToggleRow } from '@/components/library/ToggleRow';
import { TopBar } from '@/components/library/TopBar';
import { formatNumber, toFaDigits } from '@/lib/format';
import { isValidPhone, normalizePhone, phoneError } from '@/lib/validation';
import { toast } from '@/ui/toast';
import { useCourierNav } from '../nav/nav';
import type { CourierScreenProps } from '../screens/types';
import { fleetApi, forgetFleet, signOutFleet, type FleetDriver, type FleetMe } from './api';
import s from './fleet.module.css';

const VEHICLE = { motorcycle: 'موتور', car: 'خودرو' } as const;
type Vehicle = keyof typeof VEHICLE;
const VEHICLES = (Object.keys(VEHICLE) as Vehicle[]).map((key) => ({ key, label: VEHICLE[key] }));
const FAILED = 'انجام نشد؛ دوباره تلاش کنید';

function addError(status: number): string {
  if (status === 409) return 'این شماره همین حالا پیک است یا در یک ناوگان ثبت شده است.';
  if (status === 403) return 'ناوگان شما معلق است و نمی‌توانید پیک اضافه کنید.';
  if (status === 422 || status === 400) return 'نام یا شماره درست نیست.';
  if (status === 429) return 'چند دقیقه دیگر دوباره تلاش کنید';
  return FAILED;
}

function AddDriver({ onAdded }: { onAdded: (d: FleetDriver) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleType, setVehicle] = useState<Vehicle>('motorcycle');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = name.trim().length >= 2 && isValidPhone(normalizePhone(phone));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data, response } = await fleetApi().POST('/f/drivers', {
        body: { name: name.trim(), phone: normalizePhone(phone), vehicleType },
      });
      if (!data) return setError(addError(response.status));
      setName('');
      setPhone('');
      onAdded(data);
      toast('پیک اضافه شد؛ با همین شماره وارد اپ پیک می‌شود.', 'info', 3200);
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={s.card} onSubmit={(e) => void submit(e)} noValidate>
      <h2>افزودن پیک</h2>
      <TextField label="نام پیک" value={name} onChange={setName} />
      <TextField
        label="شماره‌ی موبایل پیک"
        value={phone}
        onChange={setPhone}
        numeric
        maxDigits={11}
        inputMode="numeric"
        error={phoneError(phone)}
        hint="پیک با همین شماره وارد اپ می‌شود و سفارش می‌گیرد."
      />
      <SegTabs label="وسیله" items={VEHICLES} active={vehicleType} onPick={(k) => setVehicle(k as Vehicle)} />
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" block disabled={!ready} loading={busy}>
        افزودن
      </Button>
    </form>
  );
}

/** The fleet manager's page (D-257): the fleet, its drivers, add / switch off a driver. */
export function FleetScreen(_props: CourierScreenProps) {
  const [me, setMe] = useState<FleetMe | null>(null);
  const [drivers, setDrivers] = useState<FleetDriver[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');

  const toLogin = () => useCourierNav.getState().resetTo('login');
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [fleet, page] = await Promise.all([
        fleetApi().GET('/f/me'),
        fleetApi().GET('/f/drivers', { params: { query: { limit: 50 } } }),
      ]);
      if (!fleet.data || !page.data) return setFailed(true);
      setMe(fleet.data);
      setDrivers(page.data.items);
      setNext(page.data.nextCursor ?? null);
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'e401') {
        forgetFleet();
        toLogin();
      } else setFailed(true);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the page
    void load();
  }, [load]);

  const more = async () => {
    if (!next || busy) return;
    setBusy('more');
    try {
      const { data } = await fleetApi().GET('/f/drivers', { params: { query: { limit: 50, cursor: next } } });
      if (!data) return toast(FAILED, 'warn');
      setDrivers((d) => [...d, ...data.items]);
      setNext(data.nextCursor ?? null);
    } catch {
      toast(FAILED, 'warn');
    } finally {
      setBusy('');
    }
  };
  const flip = async (d: FleetDriver) => {
    if (busy) return;
    setBusy(d.id);
    try {
      const { data } = await fleetApi().PATCH('/f/drivers/{id}', {
        params: { path: { id: d.id } },
        body: { active: !d.active },
      });
      if (!data) return toast(FAILED, 'warn');
      setDrivers((all) => all.map((x) => (x.id === d.id ? data : x)));
      setMe((m) =>
        m ? { ...m, drivers: { ...m.drivers, active: Number(m.drivers.active) + (data.active ? 1 : -1) } } : m,
      );
    } catch {
      toast(FAILED, 'warn');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={s.wrap}>
      <TopBar title={me?.name ?? 'ناوگان من'} level={1} />
      <div className={s.page}>
        {failed ? <ErrorState text="اطلاعات ناوگان دریافت نشد." onRetry={() => void load()} /> : null}
        {!me && !failed ? <LoadingState variant="list" rows={4} /> : null}
        {me ? (
          <>
            {me.status === 'suspended' ? (
              <p className={s.error} role="alert">
                ناوگان شما معلق است. برای پیگیری با پشتیبانی تماس بگیرید.
              </p>
            ) : null}
            <p className={s.count}>
              {formatNumber(Number(me.drivers.total))} پیک، {formatNumber(Number(me.drivers.active))} فعال
            </p>
            {me.status === 'suspended' ? null : (
              <AddDriver
                onAdded={(d) => {
                  setDrivers((all) => [d, ...all]);
                  setMe((m) =>
                    m
                      ? {
                          ...m,
                          drivers: { total: Number(m.drivers.total) + 1, active: Number(m.drivers.active) + 1 },
                        }
                      : m,
                  );
                }}
              />
            )}
            <section className={s.list} aria-label="پیک‌های ناوگان">
              {drivers.length === 0 ? (
                <EmptyState title="هنوز پیکی اضافه نکرده‌اید" text="نام و شماره‌ی اولین پیک را وارد کنید." />
              ) : (
                drivers.map((d) => (
                  <ToggleRow
                    key={d.id}
                    title={d.name}
                    sub={`\u2066${toFaDigits(d.phoneMasked)}\u2069 · ${VEHICLE[d.vehicleType]} · ${d.active ? 'فعال' : 'غیرفعال'}`}
                    on={d.active}
                    disabled={busy === d.id || me.status === 'suspended'}
                    onFlip={() => void flip(d)}
                  />
                ))
              )}
              {next ? (
                <Button variant="secondary" loading={busy === 'more'} onClick={() => void more()}>
                  نمایش بیشتر
                </Button>
              ) : null}
            </section>
          </>
        ) : null}
        <Button variant="ghost" onClick={() => void signOutFleet().then(toLogin)}>
          خروج
        </Button>
      </div>
    </div>
  );
}
