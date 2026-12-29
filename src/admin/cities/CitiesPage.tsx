import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';
import type { CityPayload } from '../validation/city';
import { CityFormDialog } from './CityFormDialog';

/** The server may hold a city whose radius was never set. */
const radius = (km: number | null | undefined) => (km == null ? 'ثبت نشده' : `${toFaDigits(km)} کیلومتر`);

type Config = components['schemas']['AdminCityConfig'];

type Pending =
  | { kind: 'create'; payload: CityPayload }
  | { kind: 'edit'; city: Config; payload: CityPayload }
  | { kind: 'toggle'; city: Config };

const phoneText = (p: string | null | undefined) => p ?? 'تلفن عمومی';
const coords = (c: Config['center']) => `${toFaDigits(c.lat)}، ${toFaDigits(c.lng)}`;
const workDays = (c: Config) =>
  c.hours.days.length ? `${toFaDigits(c.hours.days.length)} روز در هفته` : 'ثبت نشده';

/**
 * «شهرها و محدوده‌ها» (KAN-235, super only): open a city, set its map centre, delivery zone, working hours and
 * support-phone override. Every write is a risky action (reason + password, audited). A city starts inactive.
 */
export default function CitiesPage() {
  const [items, setItems] = useState<Config[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<{ city: Config | null } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/city-settings')
      .then(
        ({ data }) => {
          if (!live) return;
          setFailed(!data);
          if (data) setItems(data.items);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!items) return <LoadingState variant="list" rows={3} />;

  const inputOf = (c: Config): CityPayload => ({
    name: c.name,
    center: c.center,
    radiusKm: c.radiusKm,
    hours: c.hours,
    supportPhone: c.supportPhone ?? null,
  });
  const close = () => setPending(null);
  const done = () => {
    close();
    reload();
  };

  return (
    <section className={s.page}>
      <div className={m.row}>
        <p className={s.sub}>شهر جدید، مرکز نقشه، محدوده‌ی ارسال و ساعت کاری.</p>
        <Button onClick={() => setForm({ city: null })}>شهر جدید</Button>
      </div>
      <div className={m.scroll}>
        <table className={m.table} aria-label="شهرها">
          <thead>
            <tr>
              <th>شهر</th>
              <th>وضعیت</th>
              <th>مرکز نقشه</th>
              <th>شعاع</th>
              <th>ساعت کاری</th>
              <th>رستوران</th>
              <th>پیک</th>
              <th>تلفن پشتیبانی</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id}>
                <td>
                  <strong>{c.name}</strong>
                </td>
                <td>
                  <Badge text={c.active ? 'فعال' : 'به‌زودی'} tone={c.active ? 'green' : 'amber'} />
                </td>
                <td>
                  <bdi dir="ltr">{coords(c.center)}</bdi>
                </td>
                <td>{radius(c.radiusKm)}</td>
                <td>{workDays(c)}</td>
                <td>{toFaDigits(c.restaurantCount)}</td>
                <td>{toFaDigits(c.courierCount)}</td>
                <td>
                  {c.supportPhone ? <bdi dir="ltr">{toFaDigits(c.supportPhone)}</bdi> : phoneText(null)}
                </td>
                <td>
                  <div className={m.actions}>
                    <Button
                      variant="ghost"
                      aria-label={`ویرایش ${c.name}`}
                      onClick={() => setForm({ city: c })}
                    >
                      ویرایش
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`${c.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'} ${c.name}`}
                      onClick={() => setPending({ kind: 'toggle', city: c })}
                    >
                      {c.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form ? (
        <CityFormDialog
          key={form.city?.id ?? 'new'}
          city={form.city}
          onClose={() => setForm(null)}
          onSubmit={(payload) => {
            setPending(form.city ? { kind: 'edit', city: form.city, payload } : { kind: 'create', payload });
            setForm(null);
          }}
        />
      ) : null}

      {pending?.kind === 'create' ? (
        <RiskyActionDialog
          title={`ساخت شهر ${pending.payload.name}`}
          text="شهر غیرفعال ساخته می‌شود؛ بعد از کامل شدن محدوده و ساعت کاری آن را فعال کنید."
          changes={[
            { label: 'شهر', before: '—', after: pending.payload.name },
            { label: 'وضعیت', before: '—', after: 'غیرفعال' },
          ]}
          confirmLabel="ساخت شهر"
          tone="primary"
          successMessage="شهر ساخته شد."
          submit={(c, key) =>
            adminApi().POST('/admin/city-settings', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...pending.payload, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'edit' ? (
        <RiskyActionDialog
          title={`ذخیره‌ی ${pending.city.name}`}
          text="تغییر محدوده و ساعت کاری روی سفارش‌های تازه‌ی این شهر اثر می‌گذارد و در گزارش فعالیت ثبت می‌شود."
          changes={[
            {
              label: 'مرکز نقشه',
              before: coords(pending.city.center),
              after: coords(pending.payload.center),
            },
            {
              label: 'شعاع محدوده',
              before: radius(pending.city.radiusKm),
              after: radius(pending.payload.radiusKm),
            },
            {
              label: 'ساعت کاری',
              before: workDays(pending.city),
              after: pending.payload.hours.days.length
                ? `${toFaDigits(pending.payload.hours.days.length)} روز در هفته`
                : 'ثبت نشده',
            },
            {
              label: 'تلفن پشتیبانی',
              before: phoneText(pending.city.supportPhone),
              after: phoneText(pending.payload.supportPhone),
            },
          ]}
          confirmLabel="ذخیره"
          tone="primary"
          successMessage="شهر ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/city-settings/{id}', {
              params: { path: { id: pending.city.id }, header: { 'Idempotency-Key': key } },
              body: { ...pending.payload, active: pending.city.active, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'toggle' ? (
        <RiskyActionDialog
          title={`${pending.city.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'} ${pending.city.name}`}
          text={
            pending.city.active
              ? 'مشتریان این شهر پیام «به‌زودی» می‌بینند و سفارش‌گیری متوقف می‌شود.'
              : 'سفارش‌گیری در این شهر شروع می‌شود؛ مطمئن شوید رستوران و پیک دارد.'
          }
          changes={[
            {
              label: 'وضعیت',
              before: pending.city.active ? 'فعال' : 'غیرفعال',
              after: pending.city.active ? 'غیرفعال' : 'فعال',
            },
          ]}
          confirmLabel={pending.city.active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
          tone={pending.city.active ? 'danger' : 'primary'}
          successMessage="وضعیت شهر عوض شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/city-settings/{id}', {
              params: { path: { id: pending.city.id }, header: { 'Idempotency-Key': key } },
              body: { ...inputOf(pending.city), active: !pending.city.active, ...c },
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
