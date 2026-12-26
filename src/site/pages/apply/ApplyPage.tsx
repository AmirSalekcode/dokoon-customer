import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { PartnerRequestBody } from '@/api/types';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { Icon } from '@/components/primitives/Icon';
import { siteApi } from '../../auth/session';
import { useSiteCity } from '../../lib/city';
import { useCities } from '../../lib/publicData';
import { back, useRouter } from '../../router/router';
import { validateApply, VEHICLES, type PartnerKind } from '../../validation/apply';
import { StaticPage } from '../static/StaticPage';
import s from './ApplyPage.module.css';
import { BRAND } from '@/brand';

interface Field {
  id: string;
  label: string;
  maxLength?: number;
  autoComplete?: string;
  options?: readonly string[];
}

const FORMS: Record<PartnerKind, { title: string; intro: string; fields: Field[] }> = {
  restaurant: {
    title: 'ثبت‌نام رستوران',
    intro: `رستوران یا کافه‌ی خود را به ${BRAND.name} اضافه کنید تا سفارش آنلاین بگیرید.`,
    fields: [
      { id: 'business', label: 'نام رستوران', maxLength: 60, autoComplete: 'organization' },
      { id: 'name', label: 'نام مالک', maxLength: 60, autoComplete: 'name' },
      { id: 'address', label: 'آدرس رستوران', maxLength: 300, autoComplete: 'street-address' },
    ],
  },
  courier: {
    title: 'همکاری با پیک',
    intro: `با وسیله‌ی نقلیه‌ی خود در ساعت‌های دلخواه سفارش‌های ${BRAND.name} را برسانید.`,
    fields: [
      { id: 'name', label: 'نام و نام خانوادگی', maxLength: 60, autoComplete: 'name' },
      { id: 'vehicle', label: 'نوع وسیله‌ی نقلیه', options: VEHICLES },
      { id: 'area', label: 'محدوده‌ی فعالیت', maxLength: 120 },
    ],
  },
};

const FAILED = 'ثبت درخواست انجام نشد. کمی بعد دوباره تلاش کنید.';
const TOO_MANY = 'درخواست‌های زیادی ثبت شده است. کمی بعد دوباره تلاش کنید.';

function Select(props: {
  label: string;
  value: string;
  error?: string;
  disabled?: boolean;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className={s.field}>
      <label htmlFor={id} className={s.label}>
        {props.label}
      </label>
      <select
        id={id}
        className={s.select}
        value={props.value}
        disabled={props.disabled}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? `${id}-error` : undefined}
        onChange={(e) => props.onChange(e.target.value)}
      >
        <option value="" disabled>
          {props.placeholder}
        </option>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {props.error ? (
        <p id={`${id}-error`} className={s.error} role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

function Done() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className={s.done}>
      <span className={s.ok}>
        <Icon name="check" size={36} />
      </span>
      <h2 ref={heading} tabIndex={-1}>
        درخواست شما ثبت شد
      </h2>
      <p>پس از بررسی و تأیید، همکاران ما با شما در ارتباط خواهند بود.</p>
      <Button size="lg" block onClick={back}>
        بازگشت
      </Button>
    </div>
  );
}

function ApplyForm({ kind }: { kind: PartnerKind }) {
  const form = FORMS[kind];
  const cities = useCities();
  const savedCity = useSiteCity((st) => st.cityId);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  /** Hidden from people; only a script fills it. */
  const [trap, setTrap] = useState('');

  const cityList = (cities.data ?? []).flatMap((c) =>
    c.id && c.name ? [{ value: c.id, label: c.name }] : [],
  );
  const known = (id?: string) => cityList.some((c) => c.value === id);
  // The picked city, else the one chosen on the home page, else the first active one.
  const cityId = [values.cityId, savedCity].find(known) ?? cityList[0]?.value ?? '';
  const all = { ...values, cityId };

  const set = (id: string) => (value: string) => {
    setValues((prev) => ({ ...prev, [id]: value }));
    setErrors(({ [id]: _, ...rest }) => rest);
  };
  const complete = [...form.fields.map((f) => f.id), 'phone', 'cityId'].every((id) =>
    all[id as keyof typeof all]?.trim(),
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!complete || busy) return;
    const result = validateApply(kind, all);
    setFailed('');
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    // Say nothing different to a bot, and send nothing.
    if (trap) return setDone(true);
    setBusy(true);
    try {
      // The contract lists no error answers, so the status is read from the response itself.
      const { response } = await siteApi().POST('/partner-requests', {
        // validateApply built `extra` for this kind; its shape per kind is in the contract (KAN-173).
        body: result.body as PartnerRequestBody,
      });
      // Server messages are not shown: only what the status says.
      if (response.ok) setDone(true);
      else setFailed(response.status === 429 ? TOO_MANY : FAILED);
    } catch {
      setFailed(FAILED);
    } finally {
      setBusy(false);
    }
  };

  if (done) return <Done />;
  return (
    <form className={s.form} noValidate onSubmit={(e) => void submit(e)}>
      <p>{form.intro}</p>
      {form.fields.map((f) =>
        f.options ? (
          <Select
            key={f.id}
            label={f.label}
            value={values[f.id] ?? ''}
            error={errors[f.id]}
            placeholder="انتخاب کنید"
            options={f.options.map((o) => ({ value: o, label: o }))}
            onChange={set(f.id)}
          />
        ) : (
          <TextField
            key={f.id}
            label={f.label}
            value={values[f.id] ?? ''}
            error={errors[f.id]}
            maxLength={f.maxLength}
            autoComplete={f.autoComplete}
            onChange={set(f.id)}
          />
        ),
      )}
      <TextField
        label="شماره‌ی تماس"
        numeric
        maxDigits={11}
        type="tel"
        autoComplete="tel"
        placeholder="۰۹۱۲۳۴۵۶۷۸۹"
        value={values.phone ?? ''}
        error={errors.phone}
        onChange={set('phone')}
      />
      <Select
        label="شهر"
        value={cityId}
        error={errors.cityId}
        disabled={!cityList.length}
        placeholder={cities.status === 'error' ? 'بارگذاری نشد' : 'در حال بارگذاری…'}
        options={cityList}
        onChange={set('cityId')}
      />
      {cities.status === 'error' ? (
        <Button variant="ghost" onClick={cities.reload}>
          تلاش دوباره برای فهرست شهرها
        </Button>
      ) : null}
      <div className={s.trap} aria-hidden="true">
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={trap}
          onChange={(e) => setTrap(e.target.value)}
        />
      </div>
      {failed ? (
        <p className={s.error} role="alert">
          {failed}
        </p>
      ) : null}
      <Button type="submit" size="lg" block loading={busy} disabled={!complete}>
        ثبت درخواست
      </Button>
    </form>
  );
}

/** Restaurant / courier cooperation form (`/apply?kind=`); couriers have no other flow on the site. */
export default function ApplyPage() {
  const kind: PartnerKind = useRouter((st) => st.match?.query.kind) === 'courier' ? 'courier' : 'restaurant';
  return (
    <StaticPage title={FORMS[kind].title}>
      <ApplyForm key={kind} kind={kind} />
    </StaticPage>
  );
}
