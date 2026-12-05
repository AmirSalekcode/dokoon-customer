import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/base/Button';
import { SelectCard } from '@/components/library/SelectCard';
import { Art } from '@/components/primitives/Art';
import { Icon } from '@/components/primitives/Icon';
import { PHOTO_MAX_COUNT, PHOTO_TYPES, REPORT_TYPES } from '@/features/orderForms';
import { toFaDigits } from '@/lib/format';
import { siteApi } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back, useRouter } from '../../router/router';
import { photoError, validateReport } from '../../validation/report';
import { serverMessage } from './CancelPage';
import s from './orders.module.css';

interface Photo {
  id: string;
  /** Local preview (object URL), when the browser supports it. */
  preview?: string;
}

/** Upload failure with a Persian, user-facing message. */
class UploadError extends Error {}

/** Uploads one checked image (`POST /uploads`); resolves to its id. */
async function uploadPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const { data, error } = await siteApi().POST('/uploads', {
    body: form as never,
    bodySerializer: (b: unknown) => b as FormData,
  });
  if (error !== undefined || !data?.id)
    throw new UploadError(serverMessage(error, 'بارگذاری عکس انجام نشد.'));
  return data.id;
}

/**
 * `/orders/:id/report` (KAN-155, screen-specs §4 report): type, text and up to three optional photos. A photo
 * is checked (type, size) before it is uploaded, then sent as `photoUploadIds`.
 */
export default function ReportPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const [type, setType] = useState('');
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const textId = useId();
  const fileId = useId();
  const previews = useRef<string[]>([]);
  const checked = validateReport({ typeId: type, text, photoIds: photos.map((p) => p.id) });

  useEffect(
    () => () => {
      if (typeof URL.revokeObjectURL === 'function') previews.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const addPhoto = async (file: File | undefined) => {
    if (!file) return;
    const bad = photoError(file);
    setError(bad ?? '');
    if (bad) return;
    setUploading(true);
    try {
      const upId = await uploadPhoto(file);
      const preview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined;
      if (preview) previews.current.push(preview);
      setPhotos((prev) => [...prev, { id: upId, preview }]);
    } catch (e) {
      setError(e instanceof UploadError ? e.message : 'اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!checked.ok || busy || uploading) return;
    setBusy(true);
    setError('');
    try {
      const { error: err } = await siteApi().POST('/orders/{id}/report', {
        params: { path: { id } },
        body: checked.body,
      });
      if (err !== undefined) setError(serverMessage(err, 'ثبت گزارش انجام نشد.'));
      else setDone(true);
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <PageContainer className={`${s.page} ${s.narrow} ${s.center}`}>
        <Art src="dk-mix" className={s.art} />
        <h1 className={s.title}>گزارش شما ثبت شد</h1>
        <p className={s.sub}>پشتیبانی دکون به‌زودی بررسی می‌کند.</p>
        <Button size="lg" block onClick={() => back()}>
          بازگشت به سفارش
        </Button>
      </PageContainer>
    );

  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>گزارش مشکل</h1>
      <h2 id="report-h" className={s.h}>
        چه مشکلی پیش آمد؟
      </h2>
      <div role="radiogroup" aria-labelledby="report-h" className={s.stack}>
        {REPORT_TYPES.map((r) => (
          <SelectCard
            key={r.id}
            radio
            title={r.title}
            selected={type === r.id}
            onPick={() => setType(r.id)}
          />
        ))}
      </div>
      <label htmlFor={textId} className={s.label}>
        توضیح مشکل
      </label>
      <textarea
        id={textId}
        className={s.text}
        maxLength={500}
        placeholder="مشکل را کوتاه توضیح دهید"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {photos.length ? (
        <ul className={s.photos} aria-label="عکس‌ها">
          {photos.map((p, i) => (
            <li key={p.id} className={s.photo}>
              {p.preview ? <img src={p.preview} alt={`عکس ${toFaDigits(i + 1)}`} /> : <Icon name="check" />}
              <button
                type="button"
                className={s.photoDel}
                aria-label={`حذف عکس ${toFaDigits(i + 1)}`}
                onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < PHOTO_MAX_COUNT ? (
        <>
          <input
            id={fileId}
            type="file"
            accept={PHOTO_TYPES.join(',')}
            className="visually-hidden"
            disabled={uploading}
            onChange={(e) => {
              const input = e.currentTarget;
              void addPhoto(input.files?.[0]).finally(() => {
                input.value = '';
              });
            }}
          />
          <label htmlFor={fileId} className={s.addPhoto} aria-busy={uploading || undefined}>
            <Icon name="plus" size={20} />
            <span>{uploading ? 'در حال بارگذاری عکس…' : 'افزودن عکس (اختیاری)'}</span>
          </label>
        </>
      ) : null}
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <div className={s.acts}>
        <Button size="lg" block disabled={!checked.ok || busy || uploading} onClick={() => void submit()}>
          ثبت گزارش
        </Button>
      </div>
    </PageContainer>
  );
}
