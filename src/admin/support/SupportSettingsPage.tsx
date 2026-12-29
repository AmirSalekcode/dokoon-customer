import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import { tehranIsoDay } from '@/lib/jalali';
import type { components } from '../api/schema';
import { adminApi, useAdminSession } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import { jalaliDayText } from '../marketing/dayText';
import { DayField } from '../marketing/DayField';
import s from '../restaurants/restaurants.module.css';
import {
  DAY_NAMES,
  MIME,
  parseSupport,
  ROLES,
  type ReasonForm,
  FAULTS,
  FAULT_LABEL,
  type Fault,
  type RejectForm,
  type Role,
  type SupportErrors,
  type SupportForm,
  type SupportPayload,
} from '../validation/supportSettings';
import { ROLE_LABEL } from '../validation/ticket';
import m from './support.module.css';

type Settings = components['schemas']['AdminSupportSettings'];
const MIME_LABEL: Record<string, string> = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' };

function toForm(x: Settings): SupportForm {
  const hours = Array.from({ length: 7 }, () => ({ from: '', to: '' }));
  for (const d of x.workingHours?.days ?? []) {
    const r = d.ranges?.[0];
    if (r && d.day !== undefined) hours[d.day] = { from: r.from ?? '', to: r.to ?? '' };
  }
  const reasons = { CUSTOMER: [], RESTAURANT: [], COURIER: [] } as Record<Role, ReasonForm[]>;
  for (const role of ROLES)
    reasons[role] = (x.reasons[role] ?? []).map((r) => ({
      code: r.code,
      label: r.label,
      active: r.active,
      orderRequired: !!r.orderRequired,
      isNew: false,
    }));
  return {
    phone: x.phone ?? '',
    priorityPhone: x.restaurantPriorityPhone ?? '',
    hours,
    holidays: x.workingHours?.holidays ?? [],
    grace: String(x.activeOrderGraceMinutes),
    maxCount: String(x.attachments.maxCount),
    maxMb: String(Math.round(x.attachments.maxBytes / (1024 * 1024))),
    types: x.attachments.types,
    reasons,
    rejects: (x.rejectReasons ?? []).map((r) => ({
      id: r.id,
      label: r.label,
      delivery: r.appliesTo.includes('DELIVERY'),
      pickup: r.appliesTo.includes('PICKUP'),
      fault: r.fault ?? 'NONE',
      isNew: false,
    })),
    faq: (x.restaurantFaq ?? []).map((f) => ({ ...f })),
    courierFaq: (x.courierFaq ?? []).map((f) => ({ ...f })),
  };
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={m.side}>
      <legend>
        <h3>{title}</h3>
      </legend>
      {children}
    </fieldset>
  );
}

const FAQS = [
  { key: 'faq', title: 'پرسش‌های پرتکرار رستوران' },
  { key: 'courierFaq', title: 'پرسش‌های پرتکرار پیک' },
] as const;

/**
 * «تنظیمات پشتیبانی» (KAN-244, D-206/D-220/D-221/D-222): every value the apps show about support — phones,
 * answering hours, urgent-call grace, attachment rules, ticket reasons per role, reject reasons, the restaurant
 * FAQ — is edited here, never in app code. Super admin edits (reason + password, audited); a city admin only
 * reads, with its own city's phone override.
 */
export default function SupportSettingsPage({ today: todayProp }: { today?: string }) {
  const me = useAdminSession((st) => st.me);
  const [today] = useState(() => todayProp ?? tehranIsoDay(Date.now()));
  const [server, setServer] = useState<Settings | null>(null);
  const [form, setForm] = useState<SupportForm | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [errors, setErrors] = useState<SupportErrors>({});
  const [payload, setPayload] = useState<SupportPayload | null>(null);
  const [holiday, setHoliday] = useState('');
  const canEdit = me?.role === 'super';

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/support/settings')
      .then(
        ({ data }) => {
          if (!live) return;
          setFailed(!data);
          if (data) {
            setServer(data);
            setForm(toForm(data));
          }
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (failed) return <ErrorState onRetry={() => setAttempt((n) => n + 1)} />;
  if (!server || !form) return <LoadingState variant="list" rows={4} />;
  const f = form;
  const put = (patch: Partial<SupportForm>) => setForm({ ...f, ...patch });
  const err = (k: string) => errors[k];
  const ro = !canEdit;
  const setReason = (role: Role, i: number, patch: Partial<ReasonForm>) =>
    put({
      reasons: { ...f.reasons, [role]: f.reasons[role].map((r, j) => (j === i ? { ...r, ...patch } : r)) },
    });
  const setReject = (i: number, patch: Partial<RejectForm>) =>
    put({ rejects: f.rejects.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  function save() {
    const r = parseSupport(f);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    setPayload(r.data);
  }

  return (
    <section className={s.page}>
      <p className={s.sub}>
        همه‌ی شماره‌ها، ساعت‌ها و متن‌های پشتیبانی که در اپ‌ها و سایت دیده می‌شود از همین‌جا می‌آید.
        {ro ? ' شما فقط می‌توانید ببینید؛ ویرایش با سوپر ادمین است.' : ''}
      </p>
      <fieldset disabled={ro} className={m.plain}>
        <Block title="تلفن‌ها">
          <TextField
            label="تلفن پشتیبانی"
            ltr
            numeric
            value={f.phone}
            onChange={(v) => put({ phone: v })}
            error={err('phone')}
            hint="اگر خالی باشد، دکمه‌ی تماس در اپ‌ها پنهان می‌شود."
          />
          <TextField
            label="خط اولویت‌دار رستوران"
            ltr
            numeric
            value={f.priorityPhone}
            onChange={(v) => put({ priorityPhone: v })}
            error={err('priorityPhone')}
            hint="اگر خالی باشد، رستوران‌ها همان تلفن پشتیبانی را می‌بینند؛ و اگر آن هم خالی باشد دکمه‌ی تماس پنهان می‌شود."
          />
          {(server.cityPhones ?? []).length ? (
            <>
              <p className={m.who}>
                تلفن ویژه‌ی شهر (در صفحه‌ی شهرها ویرایش می‌شود؛ اگر پر باشد جای تلفن بالا را می‌گیرد):
              </p>
              <ul>
                {(server.cityPhones ?? []).map((c) => (
                  <li key={c.cityId}>
                    {c.cityName}: <bdi dir="ltr">{c.phone}</bdi>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Block>

        <Block title="ساعت پاسخ‌گویی و تعطیلات">
          <p className={m.who}>
            برای روز بسته هر دو ساعت را خالی بگذارید. اگر همه‌ی روزها و تعطیلات خالی باشد، اپ‌ها متن «ساعت
            پاسخ‌گویی» و حالت «خارج از ساعت» را نشان نمی‌دهند.
          </p>
          {DAY_NAMES.map((d, i) => (
            <div key={d} className={m.actions}>
              <strong>{d}</strong>
              <TextField
                label={`شروع ${d}`}
                ltr
                value={f.hours[i].from}
                placeholder="۰۹:۰۰"
                onChange={(v) => put({ hours: f.hours.map((h, j) => (j === i ? { ...h, from: v } : h)) })}
              />
              <TextField
                label={`پایان ${d}`}
                ltr
                value={f.hours[i].to}
                placeholder="۱۷:۰۰"
                onChange={(v) => put({ hours: f.hours.map((h, j) => (j === i ? { ...h, to: v } : h)) })}
                error={err(`hours${i}`)}
              />
            </div>
          ))}
          <div>
            <h4>تعطیلات</h4>
            {f.holidays.length ? (
              <ul>
                {f.holidays.map((h) => (
                  <li key={h}>
                    {jalaliDayText(h)}{' '}
                    <Button
                      variant="ghost"
                      aria-label={`حذف تعطیلی ${jalaliDayText(h)}`}
                      onClick={() => put({ holidays: f.holidays.filter((x) => x !== h) })}
                    >
                      حذف
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={m.who}>تعطیلی ثبت نشده است.</p>
            )}
            {canEdit ? (
              <>
                <DayField label="روز تعطیلی" value={holiday} min={today} onChange={setHoliday} />
                <Button
                  variant="secondary"
                  disabled={!holiday || f.holidays.includes(holiday)}
                  onClick={() => {
                    put({ holidays: [...f.holidays, holiday] });
                    setHoliday('');
                  }}
                >
                  افزودن تعطیلی
                </Button>
              </>
            ) : null}
          </div>
        </Block>

        <Block title="تماس فوری و پیوست">
          <TextField
            label="مهلت «تماس فوری» بعد از تحویل"
            ltr
            numeric
            suffix="دقیقه"
            value={f.grace}
            onChange={(v) => put({ grace: v })}
            error={err('grace')}
            hint="تا این مدت بعد از تحویل سفارش، مشتری و رستوران دکمه‌ی تماس فوری را می‌بینند."
          />
          <TextField
            label="حداکثر تعداد عکس هر تیکت"
            ltr
            numeric
            value={f.maxCount}
            onChange={(v) => put({ maxCount: v })}
            error={err('maxCount')}
          />
          <TextField
            label="حداکثر حجم هر عکس"
            ltr
            numeric
            suffix="مگابایت"
            value={f.maxMb}
            onChange={(v) => put({ maxMb: v })}
            error={err('maxMb')}
          />
          <div role="group" aria-label="فرمت‌های مجاز">
            {MIME.map((t) => (
              <label key={t}>
                <input
                  type="checkbox"
                  checked={f.types.includes(t)}
                  onChange={(e) =>
                    put({ types: e.target.checked ? [...f.types, t] : f.types.filter((x) => x !== t) })
                  }
                />{' '}
                {MIME_LABEL[t]}{' '}
              </label>
            ))}
            {err('types') ? (
              <p className={m.err} role="alert">
                {err('types')}
              </p>
            ) : null}
          </div>
        </Block>

        {ROLES.map((role) => (
          <Block key={role} title={`دلیل‌های تیکت — ${ROLE_LABEL[role]}`}>
            <p className={m.who}>دلیل غیرفعال برای تیکت‌های قبلی می‌ماند، ولی کاربر آن را انتخاب نمی‌کند.</p>
            {f.reasons[role].map((r, i) => (
              <div key={`${role}-${i}`} className={m.actions}>
                <TextField
                  label={`شناسه (${ROLE_LABEL[role]} ${toFaDigits(i + 1)})`}
                  ltr
                  value={r.code}
                  readOnly={!r.isNew}
                  onChange={(v) => setReason(role, i, { code: v })}
                  error={err(`reason-${role}-${i}-code`)}
                />
                <TextField
                  label={`عنوان (${ROLE_LABEL[role]} ${toFaDigits(i + 1)})`}
                  value={r.label}
                  onChange={(v) => setReason(role, i, { label: v })}
                  error={err(`reason-${role}-${i}-label`)}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={r.active}
                    onChange={(e) => setReason(role, i, { active: e.target.checked })}
                  />{' '}
                  فعال
                </label>
                {r.isNew ? (
                  <Button
                    variant="ghost"
                    aria-label={`حذف دلیل ${ROLE_LABEL[role]} ${toFaDigits(i + 1)}`}
                    onClick={() =>
                      put({ reasons: { ...f.reasons, [role]: f.reasons[role].filter((_, j) => j !== i) } })
                    }
                  >
                    حذف
                  </Button>
                ) : null}
              </div>
            ))}
            {canEdit ? (
              <Button
                variant="secondary"
                onClick={() =>
                  put({
                    reasons: {
                      ...f.reasons,
                      [role]: [
                        ...f.reasons[role],
                        { code: '', label: '', active: true, orderRequired: false, isNew: true },
                      ],
                    },
                  })
                }
              >
                دلیل تازه برای {ROLE_LABEL[role]}
              </Button>
            ) : null}
          </Block>
        ))}

        <Block title="دلیل‌های رد سفارش (رستوران)">
          {f.rejects.map((r, i) => (
            <div key={i} className={m.actions}>
              <TextField
                label={`شناسه (رد ${toFaDigits(i + 1)})`}
                ltr
                value={r.id}
                readOnly={!r.isNew}
                onChange={(v) => setReject(i, { id: v })}
                error={err(`reject-${i}-id`)}
              />
              <TextField
                label={`عنوان (رد ${toFaDigits(i + 1)})`}
                value={r.label}
                onChange={(v) => setReject(i, { label: v })}
                error={err(`reject-${i}-label`)}
              />
              <label>
                تقصیر{' '}
                <select
                  aria-label={`تقصیر (رد ${toFaDigits(i + 1)})`}
                  value={r.fault}
                  disabled={!canEdit}
                  onChange={(e) => setReject(i, { fault: e.target.value as Fault })}
                >
                  {FAULTS.map((x) => (
                    <option key={x} value={x}>
                      {FAULT_LABEL[x]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={r.delivery}
                  onChange={(e) => setReject(i, { delivery: e.target.checked })}
                />{' '}
                ارسال
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={r.pickup}
                  onChange={(e) => setReject(i, { pickup: e.target.checked })}
                />{' '}
                حضوری
              </label>
              {err(`reject-${i}-applies`) ? (
                <p className={m.err} role="alert">
                  {err(`reject-${i}-applies`)}
                </p>
              ) : null}
              {canEdit ? (
                <Button
                  variant="ghost"
                  aria-label={`حذف دلیل رد ${toFaDigits(i + 1)}`}
                  onClick={() => put({ rejects: f.rejects.filter((_, j) => j !== i) })}
                >
                  حذف
                </Button>
              ) : null}
            </div>
          ))}
          {canEdit ? (
            <Button
              variant="secondary"
              onClick={() =>
                put({
                  rejects: [
                    ...f.rejects,
                    { id: '', label: '', delivery: true, pickup: true, fault: 'NONE', isNew: true },
                  ],
                })
              }
            >
              دلیل رد تازه
            </Button>
          ) : null}
        </Block>

        {FAQS.map(({ key, title }) => (
          <Block key={key} title={title}>
            {f[key].map((x, i) => (
              <div key={i} className={m.form}>
                <TextField
                  label={`سؤال ${toFaDigits(i + 1)}`}
                  value={x.q}
                  maxLength={200}
                  onChange={(v) => put({ [key]: f[key].map((y, j) => (j === i ? { ...y, q: v } : y)) })}
                  error={err(`${key}-${i}`)}
                />
                <TextField
                  label={`پاسخ ${toFaDigits(i + 1)}`}
                  rows={3}
                  value={x.a}
                  maxLength={2000}
                  onChange={(v) => put({ [key]: f[key].map((y, j) => (j === i ? { ...y, a: v } : y)) })}
                />
                {canEdit ? (
                  <Button
                    variant="ghost"
                    aria-label={`حذف پرسش ${toFaDigits(i + 1)}`}
                    onClick={() => put({ [key]: f[key].filter((_, j) => j !== i) })}
                  >
                    حذف
                  </Button>
                ) : null}
              </div>
            ))}
            {canEdit ? (
              <Button variant="secondary" onClick={() => put({ [key]: [...f[key], { q: '', a: '' }] })}>
                پرسش تازه
              </Button>
            ) : null}
          </Block>
        ))}
      </fieldset>

      {canEdit ? (
        <div className={m.actions}>
          <Button onClick={save}>ذخیره‌ی تنظیمات</Button>
          {Object.keys(errors).length ? (
            <p className={m.err} role="alert">
              چند فیلد درست پر نشده؛ پیام‌های زیر هر فیلد را ببینید.
            </p>
          ) : null}
        </div>
      ) : null}

      {payload ? (
        <RiskyActionDialog
          title="ذخیره‌ی تنظیمات پشتیبانی"
          text="این مقدارها در همه‌ی اپ‌ها و سایت اعمال می‌شود و در گزارش فعالیت ثبت می‌شود."
          changes={[
            {
              label: 'تلفن پشتیبانی',
              before: server.phone ?? 'خالی (دکمه‌ی تماس پنهان)',
              after: payload.phone ?? 'خالی (دکمه‌ی تماس پنهان)',
            },
            {
              label: 'خط رستوران',
              before: server.restaurantPriorityPhone ?? 'خالی',
              after: payload.restaurantPriorityPhone ?? 'خالی',
            },
            {
              label: 'ساعت پاسخ‌گویی',
              before: server.workingHours ? 'ثبت‌شده' : 'خالی',
              after: payload.workingHours ? 'ثبت‌شده' : 'خالی',
            },
            {
              label: 'مهلت تماس فوری',
              before: `${toFaDigits(server.activeOrderGraceMinutes)} دقیقه`,
              after: `${toFaDigits(payload.activeOrderGraceMinutes)} دقیقه`,
            },
          ]}
          confirmLabel="ذخیره"
          successMessage="تنظیمات پشتیبانی ذخیره شد."
          submit={(c, key) =>
            adminApi().PUT('/admin/support/settings', {
              params: { header: { 'Idempotency-Key': key } },
              body: { ...payload, ...c },
            })
          }
          onDone={() => {
            setPayload(null);
            setAttempt((n) => n + 1);
          }}
          onClose={() => setPayload(null)}
          onReload={() => {
            setPayload(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
    </section>
  );
}
