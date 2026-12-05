import { useId, useState } from 'react';
import { Button } from '@/components/base/Button';
import { toast } from '@/ui/toast';
import { siteApi, useSiteSession } from '../../auth/session';
import { goUrl } from '../../router/router';
import { buildPath } from '../../router/routes';
import { SUPPORT_TEXT_MAX, validateSupportMessage } from '../../validation/support';
import s from './static.module.css';

const serverMessage = (err: unknown) =>
  (err as { message?: string } | undefined)?.message || 'ارسال پیام انجام نشد.';

/**
 * «ارسال پیام» of the support page (KAN-177, D-186): the customer app's support form. Anyone can write;
 * sending needs a customer sign-in, which comes back to this page.
 */
export function SupportMessage() {
  const signedIn = useSiteSession((st) => st.customer === 'in');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const textId = useId();
  const checked = validateSupportMessage(text);

  const send = async () => {
    if (!checked.ok || busy) return;
    if (!signedIn) {
      goUrl(buildPath('login', {}, { after: buildPath('support') }));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error: err } = await siteApi().POST('/support/messages', { body: checked.body });
      if (err !== undefined) {
        setError(serverMessage(err));
        return;
      }
      setText('');
      toast('پیام شما ارسال شد', 'success');
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={s.form} aria-labelledby={`${textId}-h`}>
      <h2 id={`${textId}-h`} className={s.heading}>
        ارسال پیام
      </h2>
      <label htmlFor={textId} className={s.label}>
        پیام شما
      </label>
      <textarea
        id={textId}
        className={s.field}
        maxLength={SUPPORT_TEXT_MAX}
        placeholder="مشکل یا پیشنهاد خود را بنویسید"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <Button size="lg" block loading={busy} disabled={!checked.ok} onClick={() => void send()}>
        ارسال پیام
      </Button>
    </section>
  );
}
