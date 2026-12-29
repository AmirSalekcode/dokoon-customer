import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { isValidSheba, normalizeSheba } from '@/lib/validation';
import type { components } from '../api/schema';
import { adminApi } from '../auth/session';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import { RiskyActionDialog } from '../components/RiskyActionDialog';

type Account = components['schemas']['PayoutAccount'];
export interface PayoutTarget {
  kind: Account['kind'];
  id: string;
  name: string;
}

/**
 * «بررسی شبا» (D-260, super only): the admin looks the account's owner up at the bank and records the name. The
 * full Sheba is shown only on request (audited by the server) and lives in this dialog only. A fleet has no
 * Sheba page of its own, so its number is typed here.
 */
export function PayoutAccountDialog({
  target: t,
  onClose,
  onDone,
}: {
  target: PayoutTarget;
  onClose: () => void;
  onDone: () => void;
}) {
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheba, setSheba] = useState('');
  const [holder, setHolder] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const path = { kind: t.kind, id: t.id };

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/payout-accounts/{kind}/{id}', { params: { path: { kind: t.kind, id: t.id } } })
      .then(
        ({ data }) => {
          if (!live) return;
          setFailed(!data);
          if (!data) return;
          setAccount(data);
          setHolder(data.holderName ?? '');
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [t.kind, t.id, attempt]);

  async function reveal() {
    setBusy(true);
    setErr('');
    try {
      const { data, error } = await adminApi().POST('/admin/payout-accounts/{kind}/{id}/reveal', {
        params: { path },
      });
      if (data) setSheba(data.value);
      else setErr(error?.message ?? 'شبا دریافت نشد؛ دوباره تلاش کنید.');
    } catch {
      setErr('شبا دریافت نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  function next(e: FormEvent) {
    e.preventDefault();
    if (!isValidSheba(sheba)) return setErr('شماره‌ی شبا درست نیست.');
    if (holder.trim().length < 2) return setErr('نام صاحب حساب را همان‌طور که بانک نشان می‌دهد بنویسید.');
    setAsk(true);
  }

  if (ask)
    return (
      <RiskyActionDialog
        title={`ثبت بررسی شبا · ${t.name}`}
        text="بعد از ثبت، واریز به همین حساب ممکن می‌شود. اگر شبا عوض شود، دوباره باید بررسی شود."
        changes={[{ label: 'صاحب حساب', before: account?.holderName ?? '—', after: holder.trim() }]}
        confirmLabel="ثبت بررسی"
        tone="primary"
        successMessage="حساب بررسی و ثبت شد."
        submit={(confirm, key) =>
          adminApi().PUT('/admin/payout-accounts/{kind}/{id}', {
            params: { path, header: { 'Idempotency-Key': key } },
            body: { sheba: normalizeSheba(sheba), holderName: holder.trim(), ...confirm },
          })
        }
        onDone={onDone}
        onClose={() => setAsk(false)}
        onReload={() => {
          setAsk(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  return (
    <AdminDialog title={`بررسی شبا · ${t.name}`} onClose={onClose}>
      {failed ? (
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
      ) : !account ? (
        <LoadingState variant="list" rows={2} />
      ) : (
        <form className={d.form} onSubmit={next} noValidate autoComplete="off">
          <p className={d.text}>
            {account.verified
              ? `این حساب بررسی شده و به نام «${account.holderName ?? ''}» است.`
              : 'این حساب هنوز بررسی نشده است؛ صاحب شبا را در بانک ببینید و نام او را ثبت کنید.'}
          </p>
          {account.shebaMasked ? (
            <p className={d.text}>
              شبای ثبت‌شده: <bdi dir="ltr">{account.shebaMasked}</bdi> {account.bank}
            </p>
          ) : null}
          <TextField
            label="شماره‌ی شبا"
            ltr
            maxLength={34}
            value={sheba}
            onChange={(v) => {
              setSheba(v);
              setErr('');
            }}
            placeholder="IR…"
          />
          {account.shebaMasked ? (
            <Button variant="secondary" onClick={() => void reveal()} disabled={busy}>
              نمایش شبای کامل (در گزارش ثبت می‌شود)
            </Button>
          ) : null}
          <TextField
            label="نام صاحب حساب"
            maxLength={120}
            value={holder}
            onChange={(v) => {
              setHolder(v);
              setErr('');
            }}
          />
          {err ? (
            <p className={d.er} role="alert">
              {err}
            </p>
          ) : null}
          <div className={d.actions}>
            <Button variant="secondary" onClick={onClose}>
              انصراف
            </Button>
            <Button type="submit" disabled={busy}>
              ادامه
            </Button>
          </div>
        </form>
      )}
    </AdminDialog>
  );
}
