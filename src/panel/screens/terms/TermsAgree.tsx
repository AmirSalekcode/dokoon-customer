import { useEffect } from 'react';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { ToggleRow } from '@/components/library/ToggleRow';
import { useTerms } from '../../state/terms';
import { TERMS_CHECK } from './TermsScreen';
import { TermsBody } from './TermsBody';
import s from './terms.module.css';

/** Registration: the current partner terms to read (collapsed) and the explicit acceptance (D-250). */
export function TermsAgree({ agree, onAgree }: { agree: boolean; onAgree: (v: boolean) => void }) {
  const { terms, status } = useTerms();
  useEffect(() => {
    void useTerms.getState().load();
  }, []);
  if (status === 'error')
    return <ErrorState text="متن قوانین دریافت نشد." onRetry={() => void useTerms.getState().load()} />;
  if (!terms) return <LoadingState variant="list" rows={2} />;
  return (
    <div className={s.box}>
      <details>
        <summary className={s.sum}>{terms.title}</summary>
        <TermsBody body={terms.body} />
      </details>
      <ToggleRow title={TERMS_CHECK} on={agree} onFlip={() => onAgree(!agree)} />
    </div>
  );
}
