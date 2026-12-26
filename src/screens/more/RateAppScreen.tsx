import { useId, useState } from 'react';
import { api } from '@/api/client';
import { isLoggedIn, useAuthFlow } from '@/auth/flow';
import { Button } from '@/components/base/Button';
import { StarPicker } from '@/components/library/StarPicker';
import { TopBar } from '@/components/library/TopBar';
import { Icon } from '@/components/primitives/Icon';
import { useTicketSender } from '@/features/supportApi';
import { toFaDigits } from '@/lib/format';
import { useNav } from '@/nav/nav';
import { toast } from '@/ui/toast';
import type { ScreenProps } from '../registry';
import s from './more.module.css';
import { BRAND } from '@/brand';

const LABELS = ['خیلی بد', 'بد', 'معمولی', 'خوب', 'عالی'];

/**
 * Rate the app (screen-specs §6 rateapp). Stars alone need no account and go nowhere yet (store links
 * Bazaar/Myket/Play are still open). Free text is feedback to support: a ticket with the reason «سایر»
 * (D-228, the old POST /support/messages is gone). That needs an account; after login the user returns
 * here with the stars and text kept.
 */
export function RateAppScreen({ route }: ScreenProps) {
  const { back } = useNav.getState();
  const [stars, setStars] = useState(Math.min(5, Number(route.params.stars) || 0));
  const [text, setText] = useState(route.params.text ?? '');
  const send = useTicketSender();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const textId = useId();

  const submit = async () => {
    if (!text.trim()) {
      setDone(true);
      return;
    }
    if (!isLoggedIn()) {
      // Replace this screen with login; after login the same screen opens again with the draft.
      useAuthFlow.getState().setIntent({ screen: 'rateapp', params: { stars: String(stars), text } });
      useNav.getState().setTop('login');
      return;
    }
    setBusy(true);
    setError('');
    const res = await send(
      (key) =>
        api.POST('/support/tickets', {
          params: { header: { 'Idempotency-Key': key } },
          body: {
            reasonCode: 'other',
            text: `امتیاز به اپ: ${toFaDigits(stars)} از ${toFaDigits(5)}\n${text.trim()}`,
            attachmentIds: [],
            orderId: null,
          },
        }),
      () => {
        toast('نظر شما به پشتیبانی رسید', 'success');
        setDone(true);
      },
    );
    if (!res.ok) setError(res.message);
    setBusy(false);
  };

  return (
    <div className={s.page}>
      <TopBar title={`امتیاز به ${BRAND.name}`} onBack={() => back()} />
      {done ? (
        <div className={s.done}>
          <span className={s.ok}>
            <Icon name="check" size={36} />
          </span>
          <h2>ممنون از امتیاز شما</h2>
          <p className={s.desc}>نظر شما به بهتر شدن {BRAND.name} کمک می‌کند.</p>
          <Button size="lg" block onClick={() => back()}>
            بازگشت
          </Button>
        </div>
      ) : (
        <div className={s.body}>
          <p className={s.desc}>از کار با {BRAND.name} چقدر راضی بودید؟</p>
          <StarPicker
            name={`امتیاز به ${BRAND.name}`}
            label={stars ? LABELS[stars - 1] : ''}
            items={[1, 2, 3, 4, 5].map((n) => ({
              label: `${toFaDigits(n)} ستاره`,
              on: n <= stars,
              onPick: () => setStars(n),
            }))}
          />
          <label htmlFor={textId} className={s.label}>
            نظر یا پیشنهاد شما (اختیاری)
          </label>
          <textarea
            id={textId}
            className={s.text}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error ? (
            <p className={s.alert} role="alert">
              {error}
            </p>
          ) : null}
          <Button size="lg" block loading={busy} disabled={!stars} onClick={() => void submit()}>
            ثبت امتیاز
          </Button>
        </div>
      )}
    </div>
  );
}
