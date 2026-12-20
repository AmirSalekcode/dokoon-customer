import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { toFaDigits } from '@/lib/format';
import type { components } from '../api/schema';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import {
  DAY_NAMES,
  emptyHours,
  parseCity,
  type CityErrors,
  type CityForm,
  type CityPayload,
} from '../validation/city';
import m from './cities.module.css';

type Config = components['schemas']['AdminCityConfig'];

function toForm(c: Config | null): CityForm {
  const hours = emptyHours();
  for (const day of c?.hours.days ?? [])
    day.ranges.slice(0, 2).forEach((r, i) => {
      hours[day.day][i] = { from: r.from, to: r.to };
    });
  return {
    name: c?.name ?? '',
    lat: c ? String(c.center.lat) : '',
    lng: c ? String(c.center.lng) : '',
    radius: c ? String(c.radiusKm) : '',
    hours,
    supportPhone: c?.supportPhone ?? '',
  };
}

/**
 * New / edit city (KAN-235): name, map centre (coordinates), delivery zone (a radius around it), working hours
 * per weekday (up to two ranges) and an optional support-phone override. A new city is always created inactive;
 * switching it on is a separate risky action. The map provider is not needed to store coordinates.
 */
export function CityFormDialog({
  city,
  onSubmit,
  onClose,
}: {
  city: Config | null;
  onSubmit: (payload: CityPayload) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState(() => toForm(city));
  const [errors, setErrors] = useState<CityErrors>({});
  const put = (patch: Partial<CityForm>) => setF({ ...f, ...patch });
  const setRange = (day: number, slot: 0 | 1, k: 'from' | 'to', v: string) =>
    put({
      hours: f.hours.map((slots, i) =>
        i === day ? (slots.map((r, j) => (j === slot ? { ...r, [k]: v } : r)) as typeof slots) : slots,
      ),
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    const r = parseCity(f, { needHours: !!city?.active });
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    onSubmit(r.data);
  }
  return (
    <AdminDialog title={city ? `ویرایش ${city.name}` : 'شهر جدید'} onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        {city ? null : (
          <p className={d.text}>شهر ابتدا غیرفعال ساخته می‌شود تا محدوده و ساعت کاری کامل شود.</p>
        )}
        <TextField label="نام شهر" value={f.name} onChange={(v) => put({ name: v })} error={errors.name} />
        <div className={m.pair}>
          <TextField
            label="عرض جغرافیایی مرکز"
            ltr
            inputMode="decimal"
            value={f.lat}
            onChange={(v) => put({ lat: v })}
            error={errors.lat}
          />
          <TextField
            label="طول جغرافیایی مرکز"
            ltr
            inputMode="decimal"
            value={f.lng}
            onChange={(v) => put({ lng: v })}
            error={errors.lng}
          />
        </div>
        <TextField
          label="شعاع محدوده‌ی ارسال"
          ltr
          numeric
          suffix="کیلومتر"
          value={f.radius}
          onChange={(v) => put({ radius: v })}
          error={errors.radius}
          hint="محدوده یک دایره دور مرکز نقشه است."
        />
        <fieldset className={m.hours}>
          <legend>ساعت کاری</legend>
          <p className={d.text}>
            برای روز تعطیل هر دو ساعت را خالی بگذارید. هر روز می‌تواند دو بازه داشته باشد.
          </p>
          {DAY_NAMES.map((day, i) => (
            <div key={day} className={m.day}>
              <strong>{day}</strong>
              {([0, 1] as const).map((slot) => (
                <div key={slot} className={m.pair}>
                  <TextField
                    label={`شروع ${day} (بازه‌ی ${toFaDigits(slot + 1)})`}
                    ltr
                    value={f.hours[i][slot].from}
                    placeholder="۰۹:۰۰"
                    onChange={(v) => setRange(i, slot, 'from', v)}
                    error={errors[`hours${i}-${slot}`]}
                  />
                  <TextField
                    label={`پایان ${day} (بازه‌ی ${toFaDigits(slot + 1)})`}
                    ltr
                    value={f.hours[i][slot].to}
                    placeholder="۲۳:۰۰"
                    onChange={(v) => setRange(i, slot, 'to', v)}
                  />
                </div>
              ))}
              {errors[`hours${i}`] ? (
                <p className={d.er} role="alert">
                  {errors[`hours${i}`]}
                </p>
              ) : null}
            </div>
          ))}
          {errors.hours ? (
            <p className={d.er} role="alert">
              {errors.hours}
            </p>
          ) : null}
        </fieldset>
        <TextField
          label="تلفن پشتیبانی این شهر"
          ltr
          numeric
          value={f.supportPhone}
          onChange={(v) => put({ supportPhone: v })}
          error={errors.supportPhone}
          hint="اگر پر باشد جای تلفن پشتیبانی عمومی را می‌گیرد؛ اگر خالی باشد تلفن عمومی نشان داده می‌شود."
        />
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
