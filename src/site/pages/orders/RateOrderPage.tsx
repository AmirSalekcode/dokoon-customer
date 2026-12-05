import { useId, useState } from 'react';
import { Button } from '@/components/base/Button';
import { StarPicker } from '@/components/library/StarPicker';
import { toFaDigits } from '@/lib/format';
import { toast } from '@/ui/toast';
import { siteApi } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back, useRouter } from '../../router/router';
import { serverMessage } from './CancelPage';
import s from './orders.module.css';
import { RATING_TEXT_MAX } from '../../validation/order';

const LABELS = ['خیلی بد', 'بد', 'معمولی', 'خوب', 'عالی'];

const stars = (value: number, set: (n: number) => void) =>
  [1, 2, 3, 4, 5].map((n) => ({ label: `${toFaDigits(n)} ستاره`, on: n <= value, onPick: () => set(n) }));

/**
 * `/orders/:id/rate` (KAN-156, screen-specs §4 rateorder): restaurant stars required, courier optional, an
 * optional text. One rating per order — the server decides (409 → its message). The rating/penalty rule is
 * an open decision: this only sends to the existing endpoint.
 */
export default function RateOrderPage() {
  const id = useRouter((st) => st.match?.params.id ?? '');
  const [rest, setRest] = useState(0);
  const [courier, setCourier] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const textId = useId();

  const submit = async () => {
    if (!rest || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error: err } = await siteApi().POST('/orders/{id}/rating', {
        params: { path: { id } },
        body: {
          restaurantStars: rest,
          ...(courier ? { courierStars: courier } : {}),
          ...(text.trim() ? { text: text.trim() } : {}),
        },
      });
      if (err !== undefined) {
        setError(serverMessage(err, 'ثبت امتیاز انجام نشد.'));
        return;
      }
      toast('ممنون از امتیاز شما', 'success');
      back();
    } catch {
      setError('اتصال برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer className={`${s.page} ${s.narrow}`}>
      <h1 className={s.title}>امتیاز به سفارش</h1>
      <h2 className={s.h}>رستوران</h2>
      <StarPicker
        items={stars(rest, setRest)}
        label={rest ? LABELS[rest - 1] : ''}
        name="امتیاز به رستوران"
      />
      <h2 className={s.h}>پیک (اختیاری)</h2>
      <StarPicker
        items={stars(courier, setCourier)}
        label={courier ? LABELS[courier - 1] : ''}
        name="امتیاز به پیک"
      />
      <label htmlFor={textId} className={s.label}>
        نظر شما (اختیاری)
      </label>
      <textarea
        id={textId}
        className={s.text}
        maxLength={RATING_TEXT_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {error ? (
        <p className={s.alert} role="alert">
          {error}
        </p>
      ) : null}
      <div className={s.acts}>
        <Button size="lg" block disabled={!rest || busy} onClick={() => void submit()}>
          ثبت امتیاز
        </Button>
      </div>
    </PageContainer>
  );
}
