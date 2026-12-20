import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import type { components } from '../api/schema';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { BANNER_IMAGE } from '../pickers/imageCheck';
import { DestinationSelect, type Destination } from '../pickers/DestinationSelect';
import { ImageUpload } from '../pickers/ImageUpload';
import { parseBanner, type BannerErrors, type BannerKind } from '../validation/banner';
import { DayField } from './DayField';
import s from './marketing.module.css';

type Banner = components['schemas']['Banner'];
type City = components['schemas']['AdminCity'];

export interface BannerFormValues {
  title: string;
  kind: BannerKind;
  cityId: string;
  startDay: string;
  endDay: string;
  destination: Destination;
  /** A new image to upload; null = keep the saved one (edit). */
  file: File | null;
}

/**
 * New / edit banner (KAN-232, prototype «بنر جدید»): image (3:1, ≤ 2 MB), admin-only title, kind, city (a
 * city admin has exactly one), Jalali day range and a destination picked from lists — there is no URL field.
 */
export function BannerFormDialog({
  banner,
  cities,
  today,
  readSize,
  saving,
  failure,
  onSubmit,
  onClose,
}: {
  banner: Banner | null;
  cities: readonly City[];
  today: string;
  readSize?: (file: Blob) => Promise<{ width: number; height: number }>;
  saving: boolean;
  failure: string;
  onSubmit: (values: BannerFormValues) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(banner?.title ?? '');
  const [kind, setKind] = useState<BannerKind>(banner?.kind ?? 'MAIN');
  const [cityId, setCityId] = useState(
    banner?.cityId ?? (cities.length === 1 ? cities[0].id : (cities.find((c) => c.active)?.id ?? '')),
  );
  const [startDay, setStartDay] = useState(banner?.startDay ?? today);
  const [endDay, setEndDay] = useState(banner?.endDay ?? '');
  const [destination, setDestination] = useState<Destination>(
    banner ? { kind: banner.destination.kind, id: banner.destination.id } : { kind: 'offers' },
  );
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<BannerErrors>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const form = { title, kind, cityId, startDay, endDay, destination, hasImage: !!file || !!banner };
    const r = parseBanner(form, banner ? 'edit' : 'create', today);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    onSubmit({ title: title.trim(), kind, cityId, startDay, endDay, destination, file });
  }
  const clear = (k: keyof BannerErrors) => setErrors((e) => ({ ...e, [k]: undefined }));
  return (
    <AdminDialog title={banner ? `ویرایش ${banner.title}` : 'بنر جدید'} onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <ImageUpload
          label="عکس بنر"
          hint="اندازه‌ی پیشنهادی ۱۲۰۰×۴۰۰ (نسبت ۳ به ۱). PNG، JPG یا WebP، حداکثر ۲ مگابایت."
          rule={BANNER_IMAGE}
          value={file}
          currentUrl={banner?.imageUrl}
          readSize={readSize}
          onChange={(f) => {
            setFile(f);
            clear('image');
          }}
        />
        {errors.image ? (
          <p role="alert" className={s.err}>
            {errors.image}
          </p>
        ) : null}
        <TextField
          label="عنوان (فقط برای مدیریت، به مشتری نشان داده نمی‌شود)"
          value={title}
          onChange={(v) => {
            setTitle(v);
            clear('title');
          }}
          error={errors.title}
          maxLength={60}
        />
        <label>
          نوع
          <select value={kind} onChange={(e) => setKind(e.target.value as BannerKind)}>
            <option value="MAIN">بنر اصلی (بالای صفحه‌ی اصلی)</option>
            <option value="PROMO">بنر تبلیغی (میان فهرست)</option>
          </select>
        </label>
        {cities.length > 1 ? (
          <label>
            شهر
            <select
              value={cityId}
              onChange={(e) => {
                setCityId(e.target.value);
                clear('cityId');
              }}
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.active ? c.name : `${c.name} (به‌زودی)`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <DayField
          label="روز شروع نمایش"
          value={startDay}
          min={today}
          onChange={(v) => {
            setStartDay(v);
            clear('startDay');
            clear('endDay');
          }}
          error={errors.startDay}
        />
        <DayField
          label="روز پایان نمایش"
          value={endDay}
          min={today}
          onChange={(v) => {
            setEndDay(v);
            clear('endDay');
          }}
          error={errors.endDay}
        />
        <DestinationSelect
          value={destination}
          onChange={(v) => {
            setDestination(v);
            clear('destination');
          }}
        />
        {errors.destination ? (
          <p role="alert" className={s.err}>
            {errors.destination}
          </p>
        ) : null}
        {failure ? (
          <p role="alert" className={s.err}>
            {failure}
          </p>
        ) : null}
        <div className={d.actions}>
          <Button variant="secondary" onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit" loading={saving}>
            {banner ? 'ثبت ویرایش' : 'ساخت بنر'}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
