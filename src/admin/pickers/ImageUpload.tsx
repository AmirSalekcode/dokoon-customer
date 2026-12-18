import { useEffect, useId, useMemo, useState } from 'react';
import { safeImageUrl } from './safeImageUrl';
import { checkImage, imageSize, type ImageRule } from './imageCheck';
import s from './pickers.module.css';

export interface ImageUploadProps {
  label: string;
  /** Rule line under the field, e.g. «اندازه‌ی پیشنهادی ۱۲۰۰×۴۰۰ …». */
  hint: string;
  rule: ImageRule;
  /** The picked file that passed the checks (null = none). */
  value: File | null;
  onChange: (file: File | null) => void;
  /** The image already saved on the server (http/https only), shown until a new one is picked. */
  currentUrl?: string;
  /** For tests: reads the pixel size. */
  readSize?: (file: Blob) => Promise<{ width: number; height: number }>;
}

/**
 * Image field of the admin forms (KAN-214, prototype banner «عکس بنر»): type from the file bytes, size and
 * ratio checked before upload with a Persian error, then a preview. The server checks again.
 */
export function ImageUpload({
  label,
  hint,
  rule,
  value,
  onChange,
  currentUrl,
  readSize = imageSize,
}: ImageUploadProps) {
  const id = useId();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const preview = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const shown = preview ?? safeImageUrl(currentUrl);

  return (
    <div className={s.field}>
      <span className={s.label} id={`${id}-l`}>
        {label}
      </span>
      <div className={s.preview} aria-hidden={!shown}>
        {shown ? <img src={shown} alt={`پیش‌نمایش ${label}`} /> : <span>پیش‌نمایش</span>}
      </div>
      <div className={s.row}>
        <label className={s.pick}>
          <input
            className={s.file}
            type="file"
            accept={rule.types.join(',')}
            aria-labelledby={`${id}-l`}
            aria-describedby={`${id}-h${error ? ` ${id}-e` : ''}`}
            disabled={checking}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setChecking(true);
              const r = await checkImage(file, rule, readSize);
              setChecking(false);
              if (!r.ok) return setError(r.message);
              setError('');
              onChange(file);
            }}
          />
          <span>{checking ? 'در حال بررسی…' : value || currentUrl ? 'تغییر عکس' : 'انتخاب عکس'}</span>
        </label>
        {value ? (
          <button type="button" className={s.clear} onClick={() => onChange(null)}>
            حذف عکس
          </button>
        ) : null}
      </div>
      <small className={s.hint} id={`${id}-h`}>
        {hint}
      </small>
      {error ? (
        <p className={s.er} id={`${id}-e`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
