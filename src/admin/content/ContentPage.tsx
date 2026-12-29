import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { RiskyActionDialog } from '../components/RiskyActionDialog';
import m from '../marketing/marketing.module.css';
import s from '../restaurants/restaurants.module.css';

type Slug = components['schemas']['ContentSlug'];
type FaqItem = components['schemas']['AdminFaqItem'];
const PAGES: Record<Slug, string> = {
  about: 'درباره‌ی ما',
  terms: 'قوانین و مقررات',
  privacy: 'حریم خصوصی',
  'partner-terms': 'قوانین همکاری رستوران',
};
const EMPTY = { title: '', body: '', published: true };

/** One public text. Partner terms are versioned: publishing asks for a reason and the password. */
function PageForm({ slug }: { slug: Slug }) {
  const partner = slug === 'partner-terms';
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [isNew, setNew] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const load = useCallback(async () => {
    try {
      const { data } = await adminApi().GET('/admin/content/pages/{slug}', { params: { path: { slug } } });
      setFailed(!data);
      setNew(false);
      if (data) setForm(data);
    } catch (e) {
      // 404 = never written yet: start from an empty text.
      const missing = e instanceof ApiError && e.kind === 'e404';
      setFailed(!missing);
      setNew(missing);
      if (missing) setForm({ ...EMPTY, title: PAGES[slug] });
    }
  }, [slug]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the form
    void load();
  }, [load]);
  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!form) return <LoadingState variant="list" rows={2} />;
  const value = { title: form.title.trim(), body: form.body.trim(), published: form.published };
  const put = (patch: Partial<typeof EMPTY>) => {
    setForm({ ...form, ...patch });
    setError('');
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!value.title || !value.body) return setError('عنوان و متن را بنویسید.');
    if (partner) return setAsk(true);
    setBusy(true);
    try {
      const { data, error: problem } = await adminApi().PUT('/admin/content/pages/{slug}', {
        params: { path: { slug } },
        body: value,
      });
      if (!data) return setError(problem?.message ?? 'ذخیره نشد؛ دوباره تلاش کنید.');
      setForm(data);
      setNew(false);
      toast('متن ذخیره شد.', 'success');
    } catch {
      setError('ذخیره نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <form className={m.card} onSubmit={submit} noValidate>
        {isNew ? (
          <p className={m.sum}>
            این متن هنوز منتشر نشده است.
            {partner ? ' تا وقتی منتشر نشود، رستوران‌ها نمی‌توانند ثبت‌نام کنند یا پیک کمکی بگیرند.' : ''}
          </p>
        ) : null}
        <TextField label="عنوان" maxLength={200} value={form.title} onChange={(title) => put({ title })} />
        <TextField
          label="متن"
          rows={14}
          maxLength={partner ? 20_000 : 25_000}
          value={form.body}
          onChange={(body) => put({ body })}
        />
        {partner ? (
          <p className={m.sum}>با انتشار متن تازه، رستوران‌ها باید دوباره آن را بپذیرند.</p>
        ) : (
          <label>
            <input
              type="checkbox"
              checked={form.published}
              onChange={(e) => put({ published: e.target.checked })}
            />{' '}
            در اپ و سایت نمایش داده شود
          </label>
        )}
        {error ? (
          <p className={m.err} role="alert">
            {error}
          </p>
        ) : null}
        <div className={m.actions}>
          <Button type="submit" disabled={busy}>
            {partner ? 'انتشار نسخه‌ی تازه' : 'ذخیره'}
          </Button>
        </div>
      </form>
      {/* outside the form: a submit in the dialog must not reach the page form */}
      {ask ? (
        <RiskyActionDialog
          title="انتشار قوانین همکاری"
          text="نسخه‌ی قبلی کنار می‌رود و همین متن ملاک ثبت‌نام و همکاری می‌شود."
          changes={[{ label: 'عنوان', before: isNew ? 'منتشر نشده' : 'نسخه‌ی فعلی', after: value.title }]}
          confirmLabel="انتشار"
          tone="primary"
          successMessage="قوانین همکاری منتشر شد."
          submit={(confirm, key) =>
            adminApi().PUT('/admin/content/pages/partner-terms', {
              params: { header: { 'Idempotency-Key': key } },
              body: { title: value.title, body: value.body, ...confirm },
            })
          }
          onDone={() => {
            setAsk(false);
            void load();
          }}
          onClose={() => setAsk(false)}
          onReload={() => {
            setAsk(false);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

/** Questions of the customer app and the site (`/support/info`); the partner lists are in support settings. */
function FaqForm() {
  const [items, setItems] = useState<FaqItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await adminApi()
      .GET('/admin/content/faqs')
      .catch(() => ({ data: undefined }));
    setFailed(!data);
    if (data) setItems(data.items);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the form
    void load();
  }, [load]);
  if (failed) return <ErrorState onRetry={() => void load()} />;
  if (!items) return <LoadingState variant="list" rows={2} />;
  const edit = (next: FaqItem[]) => {
    setItems(next);
    setError('');
  };
  const set = (i: number, patch: Partial<FaqItem>) =>
    edit(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = items.map((x) => ({ question: x.question.trim(), answer: x.answer.trim() }));
    if (clean.some((x) => !x.question || !x.answer)) return setError('سؤال و پاسخ هیچ ردیفی خالی نباشد.');
    setBusy(true);
    try {
      const { data, error: problem } = await adminApi().PUT('/admin/content/faqs', {
        body: { items: clean },
      });
      if (!data) return setError(problem?.message ?? 'ذخیره نشد؛ دوباره تلاش کنید.');
      setItems(data.items);
      toast('پرسش‌ها ذخیره شد.', 'success');
    } catch {
      setError('ذخیره نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className={m.card} onSubmit={submit} noValidate>
      {items.map((x, i) => (
        <div key={i} className={m.card}>
          <TextField
            label={`سؤال ${toFaDigits(i + 1)}`}
            maxLength={250}
            value={x.question}
            onChange={(question) => set(i, { question })}
          />
          <TextField
            label={`پاسخ ${toFaDigits(i + 1)}`}
            rows={3}
            maxLength={2000}
            value={x.answer}
            onChange={(answer) => set(i, { answer })}
          />
          <Button
            variant="ghost"
            aria-label={`حذف پرسش ${toFaDigits(i + 1)}`}
            onClick={() => edit(items.filter((_, j) => j !== i))}
          >
            حذف
          </Button>
        </div>
      ))}
      {error ? (
        <p className={m.err} role="alert">
          {error}
        </p>
      ) : null}
      <div className={m.actions}>
        <Button variant="secondary" onClick={() => edit([...items, { question: '', answer: '' }])}>
          پرسش تازه
        </Button>
        <Button type="submit" disabled={busy}>
          ذخیره
        </Button>
      </div>
    </form>
  );
}

/** «متن‌ها و قوانین» (D-262): every public text is edited here, none is written in app code. */
export default function ContentPage() {
  const [tab, setTab] = useState<Slug | 'faq'>('partner-terms');
  const tabs: [Slug | 'faq', string][] = [
    ...(Object.entries(PAGES) as [Slug, string][]),
    ['faq', 'پرسش‌های مشتری'],
  ];
  return (
    <section className={s.page}>
      <div className={m.actions} role="group" aria-label="متن‌ها">
        {tabs.map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? 'primary' : 'secondary'}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {tab === 'faq' ? <FaqForm /> : <PageForm key={tab} slug={tab} />}
    </section>
  );
}
