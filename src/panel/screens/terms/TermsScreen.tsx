import { useEffect, useState } from 'react';
import { ActionBar } from '@/components/library/ActionBar';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { ToggleRow } from '@/components/library/ToggleRow';
import { TopBar } from '@/components/library/TopBar';
import { usePanelNav } from '../../nav/nav';
import { useTerms } from '../../state/terms';
import type { PanelScreenProps } from '../StackScreens';
import { TermsBody } from './TermsBody';
import s from './terms.module.css';

export const TERMS_LEAD =
  'برای ادامه‌ی کار، قوانین همکاری را بخوانید و بپذیرید. انتخاب و به‌روز نگه‌داشتن روش ارسال مسئولیت رستوران است.';
export const TERMS_CHECK = 'قوانین همکاری را خوانده‌ام و می‌پذیرم';

/**
 * «قوانین همکاری رستوران‌ها» (D-250). `gate`: shown before any other panel screen while the profile says
 * `termsAccepted: false` (first login after a new version) — no back, one accept button. Without `gate` it
 * is the read-only page opened from the help screen. The text is always the server's.
 */
export function TermsPage({ gate = false }: { gate?: boolean }) {
  const { terms, status } = useTerms();
  // The tick belongs to one version: a newer text (after TERMS_VERSION_MISMATCH) has to be agreed to again.
  const [agreedVersion, setAgreedVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void useTerms.getState().load();
  }, []);
  const agree = !!terms && agreedVersion === terms.version;

  const accept = async () => {
    if (!agree || busy) return;
    setBusy(true);
    setError('');
    const err = await useTerms.getState().accept();
    setBusy(false);
    if (err) setError(err.message);
  };

  return (
    <div className={s.wrap}>
      <TopBar
        title={terms?.title || 'قوانین همکاری رستوران‌ها'}
        level={gate ? 1 : 2}
        onBack={gate ? undefined : () => usePanelNav.getState().back()}
      />
      <div className={s.page}>
        {status === 'error' ? (
          <ErrorState text="متن قوانین دریافت نشد." onRetry={() => void useTerms.getState().load()} />
        ) : null}
        {!terms && status !== 'error' ? <LoadingState variant="list" rows={3} /> : null}
        {terms ? (
          <>
            {gate ? <p className={s.lead}>{TERMS_LEAD}</p> : null}
            <TermsBody body={terms.body} />
            {gate ? (
              <ToggleRow
                title={TERMS_CHECK}
                on={agree}
                onFlip={() => setAgreedVersion(agree ? null : terms.version)}
              />
            ) : null}
            {error ? (
              <p className={s.err} role="alert">
                {error}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      {gate ? (
        <div className={s.dock}>
          <ActionBar
            label={busy ? 'در حال ثبت…' : 'می‌پذیرم و ادامه'}
            disabled={!terms || !agree || busy}
            onTap={() => void accept()}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Stack screen: the read-only page. */
export function TermsScreen(_props: PanelScreenProps) {
  return <TermsPage />;
}
