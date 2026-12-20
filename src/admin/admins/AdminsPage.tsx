import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import type { components } from '../api/schema';
import { adminApi, useAdminSession } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';
import { parseAdmin, type AdminErrors, type AdminForm, type AdminPayload } from '../validation/adminAccount';

type Account = components['schemas']['AdminAccount'];
type City = components['schemas']['AdminCity'];

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tehran',
});
const ROLE = { super: 'سوپر ادمین', city: 'ادمین شهر' } as const;

type Pending =
  { kind: 'create'; payload: AdminPayload; cityName: string } | { kind: 'status'; account: Account };

function NewAdminDialog({
  cities,
  onSubmit,
  onClose,
}: {
  cities: readonly City[];
  onSubmit: (payload: AdminPayload) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState<AdminForm>({ name: '', mobile: '', email: '', role: 'city', cityId: '' });
  const [errors, setErrors] = useState<AdminErrors>({});
  const put = (patch: Partial<AdminForm>) => setF({ ...f, ...patch });
  function submit(e: FormEvent) {
    e.preventDefault();
    const r = parseAdmin(f);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    onSubmit(r.data);
  }
  return (
    <AdminDialog title="ادمین جدید" onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <p className={d.text}>
          رمز عبور را شما تعیین نمی‌کنید: برای ادمین تازه یک لینک/کد پیامکی فرستاده می‌شود تا خودش رمز بگذارد.
        </p>
        <TextField label="نام" value={f.name} onChange={(v) => put({ name: v })} error={errors.name} />
        <TextField
          label="شماره‌ی موبایل"
          ltr
          numeric
          maxDigits={11}
          value={f.mobile}
          onChange={(v) => put({ mobile: v })}
          error={errors.mobile}
          hint="کد ورود به این شماره پیامک می‌شود."
        />
        <TextField
          label="ایمیل"
          ltr
          value={f.email}
          onChange={(v) => put({ email: v })}
          error={errors.email}
        />
        <label>
          نقش
          <select
            value={f.role}
            onChange={(e) => put({ role: e.target.value as AdminForm['role'], cityId: '' })}
          >
            <option value="city">ادمین شهر</option>
            <option value="super">سوپر ادمین</option>
          </select>
        </label>
        {f.role === 'city' ? (
          <label>
            شهر
            <select value={f.cityId} onChange={(e) => put({ cityId: e.target.value })}>
              <option value="">انتخاب کنید</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.active ? c.name : `${c.name} (به‌زودی)`}
                </option>
              ))}
            </select>
            {errors.cityId ? (
              <span className={d.er} role="alert">
                {errors.cityId}
              </span>
            ) : null}
          </label>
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

/**
 * «ادمین‌ها و دسترسی‌ها» (KAN-236, super only): list, create (risky: reason + your password, audited), disable /
 * enable. We never set or show a password — the server sends the new admin an SMS link/code.
 */
export default function AdminsPage() {
  const me = useAdminSession((st) => st.me);
  const [items, setItems] = useState<Account[] | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/admins')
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
  useEffect(() => {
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
  }, []);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!items) return <LoadingState variant="list" rows={3} />;
  const close = () => setPending(null);
  const done = () => {
    close();
    reload();
  };

  return (
    <section className={s.page}>
      <div className={m.row}>
        <p className={s.sub}>ساخت ادمین نیاز به دلیل و رمز عبور شما دارد.</p>
        <Button onClick={() => setForm(true)}>ادمین جدید</Button>
      </div>
      <div className={m.scroll}>
        <table className={m.table} aria-label="ادمین‌ها">
          <thead>
            <tr>
              <th>نام</th>
              <th>نقش</th>
              <th>شهر</th>
              <th>موبایل</th>
              <th>ایمیل</th>
              <th>آخرین ورود</th>
              <th>وضعیت</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td>
                  <strong>{a.name}</strong>
                </td>
                <td>
                  <Badge text={ROLE[a.role]} tone={a.role === 'super' ? 'ink' : 'amber'} />
                </td>
                <td>{a.city?.name ?? 'همه‌ی شهرها'}</td>
                <td>
                  <bdi dir="ltr">{a.mobileMasked}</bdi>
                </td>
                <td>
                  <bdi dir="ltr">{a.email}</bdi>
                </td>
                <td>{a.lastLoginAt ? when.format(new Date(a.lastLoginAt)) : 'هنوز وارد نشده'}</td>
                <td>
                  <Badge text={a.active ? 'فعال' : 'غیرفعال'} tone={a.active ? 'green' : 'red'} />
                </td>
                <td>
                  {a.id === me?.id ? null : (
                    <Button
                      variant="ghost"
                      aria-label={`${a.active ? 'غیرفعال کردن' : 'فعال کردن'} ${a.name}`}
                      onClick={() => setPending({ kind: 'status', account: a })}
                    >
                      {a.active ? 'غیرفعال کردن' : 'فعال کردن'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form ? (
        <NewAdminDialog
          cities={cities}
          onClose={() => setForm(false)}
          onSubmit={(payload) => {
            setPending({
              kind: 'create',
              payload,
              cityName: cities.find((c) => c.id === payload.cityId)?.name ?? '',
            });
            setForm(false);
          }}
        />
      ) : null}

      {pending?.kind === 'create' ? (
        <RiskyActionDialog
          title={`ساخت ادمین ${pending.payload.name}`}
          text="برای این ادمین یک لینک/کد پیامکی فرستاده می‌شود تا خودش رمز عبور بگذارد."
          changes={[
            { label: 'نام', before: '—', after: pending.payload.name },
            {
              label: 'نقش',
              before: '—',
              after: pending.payload.role === 'super' ? ROLE.super : `${ROLE.city} · ${pending.cityName}`,
            },
          ]}
          confirmLabel="ساخت ادمین"
          tone="primary"
          successMessage="ادمین ساخته شد؛ لینک تعیین رمز پیامک شد."
          submit={(c, key) =>
            adminApi().POST('/admin/admins', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...pending.payload, ...c },
            })
          }
          onDone={done}
          onClose={close}
          onReload={done}
        />
      ) : null}

      {pending?.kind === 'status' ? (
        <RiskyActionDialog
          title={`${pending.account.active ? 'غیرفعال کردن' : 'فعال کردن'} ${pending.account.name}`}
          text={
            pending.account.active
              ? 'این ادمین از همین حالا از پنل بیرون می‌رود و دیگر نمی‌تواند وارد شود.'
              : 'این ادمین دوباره می‌تواند با رمز و کد پیامکی وارد شود.'
          }
          changes={[
            {
              label: 'وضعیت',
              before: pending.account.active ? 'فعال' : 'غیرفعال',
              after: pending.account.active ? 'غیرفعال' : 'فعال',
            },
          ]}
          confirmLabel={pending.account.active ? 'غیرفعال کردن' : 'فعال کردن'}
          tone={pending.account.active ? 'danger' : 'primary'}
          successMessage="وضعیت ادمین عوض شد."
          submit={(c, key) =>
            adminApi().POST('/admin/admins/{id}/status', {
              params: { path: { id: pending.account.id }, header: { 'Idempotency-Key': key } },
              body: { active: !pending.account.active, ...c },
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
