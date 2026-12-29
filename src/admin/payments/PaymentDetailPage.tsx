import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { formatMoney } from '@/lib/format';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { RiskyActionDialog, type RiskChange } from '../components/RiskyActionDialog';
import { OrderLink } from '../orders/OrderLink';
import { goUrl, pathOf, useAdminRouter } from '../router/router';
import { isOffline } from '../table/useList';
import { PAYER_LABEL, type RefundValues } from '../validation/refund';
import { RefundFormDialog } from './RefundFormDialog';
import s from './payments.module.css';
import { MISMATCH_LABEL, MISMATCH_STATUS_LABEL, PAYMENT_STATES } from './states';
import { BRAND } from '@/brand';

type Detail = components['schemas']['PaymentDetail'];
type RefundResult = components['schemas']['RefundResult'];
type Ask = { kind: 'form' } | { kind: 'risk'; values: RefundValues } | { kind: 'code'; result: RefundResult };
type State = { kind: 'loading' } | { kind: 'error' | 'offline' | 'missing' } | { kind: 'ready'; p: Detail };

const when = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const at = (iso: string) => when.format(Date.parse(iso));

function Kv({ rows }: { rows: readonly (readonly [string, React.ReactNode])[] }) {
  return (
    <dl className={s.kv}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * «جزئیات پرداخت» (KAN-220): the card as bank + masked number only, the gateway's result, the order link and the
 * proof that the order reached the restaurant only after the gateway verified, plus «استعلام» (the server
 * asks the gateway; idempotent). Every state and action is the server's.
 */
export default function PaymentDetailPage() {
  const id = useAdminRouter((st) => st.query.get('id')) ?? '';
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [inquiring, setInquiring] = useState(false);
  const sending = useRef(false);
  const wantsRefund = useAdminRouter((st) => st.query.get('refund') === '1');
  const [ask, setAskState] = useState<Ask | null>(null);
  const [autoDone, setAutoDone] = useState(false);
  const setAsk = (a: Ask | null) => {
    setAutoDone(true);
    setAskState(a);
  };
  const refundResult = useRef<RefundResult | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const ctl = new AbortController();
    adminApi()
      .GET('/admin/payments/{id}', { params: { path: { id } }, signal: ctl.signal })
      .then(
        ({ data }) => {
          if (ctl.signal.aborted) return;
          setState(data ? { kind: 'ready', p: data } : { kind: 'error' });
        },
        (e: unknown) => {
          if (ctl.signal.aborted) return;
          if (e instanceof ApiError && e.status === 404) setState({ kind: 'missing' });
          else setState({ kind: isOffline(e) ? 'offline' : 'error' });
        },
      );
    return () => ctl.abort();
  }, [id, attempt]);

  const back = (
    <a
      className={s.link}
      href={pathOf('payments')}
      onClick={(e) => {
        e.preventDefault();
        goUrl(pathOf('payments'));
      }}
    >
      بازگشت به پرداخت‌ها
    </a>
  );
  if (state.kind === 'loading') return <LoadingState variant="list" />;
  if (state.kind === 'missing')
    return (
      <section className={s.page}>
        <p>پرداختی با این نشانی پیدا نشد یا به آن دسترسی ندارید.</p>
        {back}
      </section>
    );
  if (state.kind !== 'ready')
    return (
      <ErrorState
        text={state.kind === 'offline' ? 'به اینترنت وصل نیستید. اتصال را بررسی کنید.' : undefined}
        onRetry={reload}
      />
    );

  const p = state.p;
  const st = PAYMENT_STATES[p.state];
  const isCash = p.state === 'CASH';

  async function inquire() {
    if (sending.current) return;
    sending.current = true;
    setInquiring(true);
    try {
      const { data } = await adminApi().POST('/admin/payments/{id}/inquiry', {
        params: { path: { id: p.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
      });
      if (!data) throw new Error('inquiry');
      toast(data.message, data.answered ? 'success' : 'info');
      setState({ kind: 'ready', p: data.payment });
    } catch {
      toast('استعلام انجام نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      sending.current = false;
      setInquiring(false);
    }
  }

  const proof = p.orderSentAt
    ? `سفارش بعد از تأیید پرداخت، ${at(p.orderSentAt)} برای رستوران ارسال شد.`
    : p.orderId || p.state === 'PENDING' || p.state === 'CHARGED_UNVERIFIED'
      ? 'سفارش فقط بعد از تأیید پرداخت توسط درگاه برای رستوران ارسال می‌شود؛ تا آن زمان نرفته است.'
      : 'برای این پرداخت سفارشی ثبت نشده است.';

  return (
    <section className={s.page}>
      {back}
      <div className={s.head}>
        <h2>
          پرداخت <bdi dir="ltr">{p.id}</bdi>
        </h2>
        <Badge text={st.label} tone={st.tone} />
        {p.mismatch && (
          <Badge
            text={`${MISMATCH_LABEL[p.mismatch.type]} · ${MISMATCH_STATUS_LABEL[p.mismatch.status]}`}
            tone="red"
          />
        )}
      </div>
      <p className={s.notice}>{st.hint}</p>
      <div className={s.grid}>
        <section className={s.card} aria-labelledby="card-h">
          <h3 id="card-h">کارت پرداخت‌کننده</h3>
          {isCash ? (
            <p className={s.hint}>پرداخت نقدی است؛ کارتی ثبت نشده.</p>
          ) : (
            <Kv
              rows={[
                ['کارت', <bdi dir="ltr">{p.cardMasked ?? '—'}</bdi>],
                ['بانک', p.bank ?? '—'],
                ['مقصد هر بازپرداخت', 'فقط همین کارت'],
              ]}
            />
          )}
          <p className={s.hint}>
            شماره‌ی کامل کارت را فقط درگاه نگه می‌دارد. کارت‌به‌کارت در {BRAND.name} وجود ندارد.
          </p>
        </section>
        <section className={s.card} aria-labelledby="gw-h">
          <h3 id="gw-h">نتیجه‌ی درگاه</h3>
          <Kv
            rows={[
              ['درگاه', p.gatewayName ?? '—'],
              ['شماره‌ی مرجع', p.gatewayRef ? <bdi dir="ltr">{p.gatewayRef}</bdi> : '—'],
              ['وضعیت در درگاه', p.gatewayStatusText ?? '—'],
              ['وضعیت در سیستم', st.label],
              ['زمان ثبت', at(p.createdAt)],
              ['زمان تأیید', p.verifiedAt ? at(p.verifiedAt) : '—'],
            ]}
          />
        </section>
        <section className={s.card} aria-labelledby="ord-h">
          <h3 id="ord-h">سفارش و مبلغ</h3>
          <Kv
            rows={[
              [
                'سفارش',
                p.orderId ? (
                  <OrderLink id={p.orderId} label={`سفارش ${p.orderNumber ?? ''}`}>
                    #{p.orderNumber}
                  </OrderLink>
                ) : (
                  'ثبت نشده'
                ),
              ],
              ['مبلغ', `${formatMoney(p.amount)}`],
              ['بازپرداخت‌شده', formatMoney(p.refundedAmount)],
              ['قابل بازپرداخت', formatMoney(p.refundableAmount)],
            ]}
          />
          <p className={s.hint}>{proof}</p>
        </section>
        <section className={s.card} aria-labelledby="trail-h">
          <h3 id="trail-h">روند پرداخت</h3>
          {p.trail.length === 0 ? (
            <p className={s.hint}>رویدادی ثبت نشده است.</p>
          ) : (
            <ol className={s.trail}>
              {p.trail.map((t, i) => (
                <li key={`${t.at}-${i}`}>
                  <span>{t.text}</span>
                  <time dateTime={t.at}>{at(t.at)}</time>
                </li>
              ))}
            </ol>
          )}
          {p.refunds.length > 0 && (
            <>
              <h3>بازپرداخت‌ها</h3>
              <ul className={s.trail} aria-label="بازپرداخت‌ها">
                {p.refunds.map((r) => (
                  <li key={r.id}>
                    <span>
                      {formatMoney(r.amount)} · {r.state === 'DONE' ? 'برگشت خورد' : 'در جریان'}
                    </span>
                    <time dateTime={r.createdAt}>{at(r.createdAt)}</time>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      <div className={s.actions}>
        {p.actions.includes('INQUIRY') && (
          <Button onClick={() => void inquire()} disabled={inquiring} aria-busy={inquiring}>
            {inquiring ? 'در حال استعلام…' : 'استعلام از درگاه'}
          </Button>
        )}
        {p.actions.includes('REFUND') && p.refundableAmount > 0 && (
          <Button variant="secondary" onClick={() => setAsk({ kind: 'form' })}>
            {isCash ? 'بازپرداخت (کد تخفیف شخصی)' : 'بازپرداخت به همان کارت'}
          </Button>
        )}
      </div>
      {(ask?.kind === 'form' ||
        (!ask && !autoDone && wantsRefund && p.actions.includes('REFUND') && p.refundableAmount > 0)) && (
        <RefundFormDialog
          payment={p}
          onClose={() => setAsk(null)}
          onSubmit={(values) => setAsk({ kind: 'risk', values })}
        />
      )}
      {ask?.kind === 'risk' && (
        <RiskyActionDialog
          title={isCash ? 'بازپرداخت سفارش نقدی' : 'بازپرداخت به همان کارت'}
          text={
            isCash
              ? 'پرداخت آنلاینی وجود ندارد؛ برای مشتری یک کد تخفیف شخصی ساخته می‌شود.'
              : 'مبلغ فقط به همان کارت و از همان درگاه برمی‌گردد و قابل بازگشت نیست.'
          }
          changes={refundChanges(p, ask.values)}
          confirmLabel="ثبت بازپرداخت"
          successMessage="بازپرداخت ثبت شد."
          submit={async (c, key) => {
            const body = { ...ask.values, ...c };
            const header = { 'Idempotency-Key': key };
            // A duplicate payment is refunded by its own id, never as a refund of the order (D-260).
            const r =
              p.orderId && p.mismatch?.type !== 'DUPLICATE'
                ? await adminApi().POST('/admin/orders/{id}/refunds', {
                    params: { path: { id: p.orderId }, header },
                    body,
                  })
                : await adminApi().POST('/admin/payments/{id}/refunds', {
                    params: { path: { id: p.id }, header },
                    body,
                  });
            refundResult.current = r.data ?? null;
            return r;
          }}
          onDone={() => {
            const r = refundResult.current;
            refundResult.current = null;
            setAsk(r?.personalCode ? { kind: 'code', result: r } : null);
            reload();
          }}
          onClose={() => setAsk(null)}
          onReload={() => {
            setAsk(null);
            reload();
          }}
        />
      )}
      {ask?.kind === 'code' && ask.result.personalCode && (
        <AdminDialog title="کد تخفیف شخصی مشتری" onClose={() => setAsk(null)}>
          <p className={d.text}>
            این کد فقط همین یک بار نمایش داده می‌شود؛ آن را به مشتری برسانید. مبلغ:{' '}
            {formatMoney(ask.result.amount)}
          </p>
          <bdi dir="ltr" className={s.code}>
            {ask.result.personalCode.code}
          </bdi>
          <div className={d.actions}>
            <Button onClick={() => setAsk(null)}>بستن</Button>
          </div>
        </AdminDialog>
      )}
    </section>
  );
}

function refundChanges(p: Detail, v: RefundValues): RiskChange[] {
  return [
    {
      label: 'مبلغ بازپرداخت',
      before: `قابل بازپرداخت ${formatMoney(p.refundableAmount)}`,
      after: formatMoney(v.amount),
    },
    {
      label: 'مقصد',
      before: '—',
      after: p.state === 'CASH' ? 'کد تخفیف شخصی مشتری' : `${p.cardMasked ?? ''} · ${p.gatewayRef ?? ''}`,
    },
    { label: 'هزینه با', before: '—', after: PAYER_LABEL[v.payer] },
  ];
}
