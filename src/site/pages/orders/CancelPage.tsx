import { useId, useState } from 'react';
import { Button } from '@/components/base/Button';
import { SelectCard } from '@/components/library/SelectCard';
import { CANCEL_REASONS } from '@/features/orderForms';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back, useRouter } from '../../router/router';
import { validateCancel } from '../../validation/report';
import s from './orders.module.css';

/** The server's Persian message, or a default. */
export const serverMessage = (err: unknown, fallback: string) =>
  (err as { message?: string } | undefined)?.message || fallback;

/**
 * `/orders/:id/cancel` (KAN-155, screen-specs §4 cancel): the server decides whether the order can still be
 * canceled; when it cannot (409) its message is shown.
 */
export default function CancelPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const textId = useId();
  const checked = validateCancel({ reasonId: reason, text });

  const submit = async () => {
    if (!checked.ok || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: err } = await siteApi().POST('/orders/{id}/cancel', {
        params: { path: { id } },
        body: checked.body,
      });
      if (err !== undefined) {
        setError(serverMessage(err, 'لغو سفارش انجام نشد.'));
        return;
      }
      toast('سفارش لغو شد', 'success');
      back();
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>لغو سفارش</h1>
      <p className={s.sub}>سفارش را فقط تا پیش از تأیید رستوران می‌توانید لغو کنید.</p>
      <h2 id="cancel-h" className={s.h}>
        دلیل لغو سفارش را انتخاب کنید
      </h2>
      <div role="radiogroup" aria-labelledby="cancel-h" className={s.stack}>
        {CANCEL_REASONS.map((r) => (
          <SelectCard
            key={r.id}
            radio
            title={r.title}
            selected={reason === r.id}
            onPick={() => setReason(r.id)}
          />
        ))}
      </div>
      {reason === 'other' ? (
        <>
          <label htmlFor={textId} className={s.label}>
            توضیح
          </label>
          <textarea
            id={textId}
            className={s.text}
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </>
      ) : null}
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <div className={s.acts}>
        <Button size="lg" block variant="danger" disabled={!checked.ok || busy} onClick={() => void submit()}>
          تأیید لغو سفارش
        </Button>
        <Button size="lg" block variant="secondary" onClick={() => back()}>
          انصراف
        </Button>
      </div>
    </PageContainer>
  );
}
