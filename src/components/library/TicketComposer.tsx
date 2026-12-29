import { useEffect, useId, useRef, useState } from 'react';
import { attachmentHint, checkPhoto, type AttachmentRulesLike } from '@/lib/support';
import { toFaDigits } from '@/lib/format';
import { Button } from '../base/Button';
import { Icon } from '../primitives/Icon';
import s from './Support.module.css';

export type SendResult = { ok: true } | { ok: false; message: string };

export interface TicketComposerProps {
  /** Server rules (`SupportSettings.attachments`, D-222); maxCount 0 = no photos. */
  rules: AttachmentRulesLike;
  /** Upload one photo (`POST /uploads`, purpose=ticket). Throw an Error with a Persian message to fail. */
  onUpload: (file: File) => Promise<{ id: string }>;
  /** Send text + upload ids. A failed send keeps the draft and shows «تلاش دوباره». */
  onSend: (input: { text: string; attachmentIds: string[] }) => Promise<SendResult>;
  submitLabel: string;
  label?: string;
  placeholder?: string;
  /** Text the box starts with (the user can change it). */
  initialText?: string;
  /** Block sending (e.g. no reason picked yet). */
  blocked?: boolean;
}

interface Photo {
  id: string;
  preview?: string;
}

const MAX_TEXT = 1000;
const FAIL = 'ارسال انجام نشد؛ دوباره تلاش کنید.';

/** Ticket message box (new ticket and replies): text, photos within the server limits, retry on failure. */
export function TicketComposer({
  rules,
  onUpload,
  onSend,
  submitLabel,
  label = 'پیام',
  placeholder = 'مشکل را بنویسید',
  initialText = '',
  blocked = false,
}: TicketComposerProps) {
  const [text, setText] = useState(initialText);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const textId = useId();
  const fileId = useId();
  const hintId = useId();
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const set = previews.current;
    return () => set.forEach((u) => URL.revokeObjectURL?.(u));
  }, []);

  const drop = (p: Photo) => {
    if (p.preview) {
      URL.revokeObjectURL?.(p.preview);
      previews.current.delete(p.preview);
    }
  };

  const addPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    const bad = checkPhoto(file, rules, photos.length);
    if (bad) {
      setError(bad);
      return;
    }
    setUploading(true);
    try {
      const { id } = await onUpload(file);
      const preview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined;
      if (preview) previews.current.add(preview);
      setPhotos((ps) => [...ps, { id, preview }]);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'بارگذاری عکس انجام نشد.');
    } finally {
      setUploading(false);
    }
  };

  const remove = (i: number) => {
    setPhotos((ps) => {
      drop(ps[i]);
      return ps.filter((_, j) => j !== i);
    });
  };

  const send = async () => {
    setBusy(true);
    setError('');
    let res: SendResult;
    try {
      res = await onSend({ text: text.trim(), attachmentIds: photos.map((p) => p.id) });
    } catch {
      res = { ok: false, message: FAIL };
    }
    setBusy(false);
    if (!res.ok) {
      setError(res.message || FAIL);
      setFailed(true);
      return;
    }
    photos.forEach(drop);
    setPhotos([]);
    setText('');
    setFailed(false);
  };

  const canPick = rules.maxCount > 0 && photos.length < rules.maxCount;
  return (
    <div className={s.composer}>
      <label htmlFor={textId} className={s.label}>
        {label}
      </label>
      <textarea
        id={textId}
        className={s.field}
        maxLength={MAX_TEXT}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <span className={s.count} aria-hidden="true">
        {`${toFaDigits(text.length)} / ${toFaDigits(MAX_TEXT)}`}
      </span>
      {photos.length ? (
        <ul className={s.photos} aria-label="عکس‌ها">
          {photos.map((p, i) => (
            <li key={p.id} className={s.photo}>
              {p.preview ? (
                <img src={p.preview} alt={`عکس ${toFaDigits(i + 1)}`} />
              ) : (
                `عکس ${toFaDigits(i + 1)}`
              )}
              <button
                type="button"
                className={s.del}
                aria-label={`حذف عکس ${toFaDigits(i + 1)}`}
                onClick={() => remove(i)}
              >
                <span>
                  <Icon name="close" size={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {canPick ? (
        <>
          <input
            id={fileId}
            type="file"
            accept={rules.types.join(',')}
            className="visually-hidden"
            aria-describedby={hintId}
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void addPhoto(f);
            }}
          />
          <label htmlFor={fileId} className={s.pick}>
            <Icon name="plus" size={20} />
            {uploading ? 'در حال بارگذاری عکس…' : 'افزودن عکس (اختیاری)'}
          </label>
          <small id={hintId} className={s.sub}>
            {attachmentHint(rules)}
          </small>
        </>
      ) : null}
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <Button
        size="lg"
        block
        loading={busy}
        disabled={!text.trim() || uploading || blocked}
        onClick={() => void send()}
      >
        {failed ? 'تلاش دوباره' : submitLabel}
      </Button>
    </div>
  );
}
