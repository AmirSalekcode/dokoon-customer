import { useState } from 'react';
import { api } from '@/api/client';
import { orElse, unwrap, useApi } from '@/api/useApi';
import { EmptyState } from '@/components/library/EmptyState';
import { ErrorState } from '@/components/library/ErrorState';
import { FaqItem } from '@/components/library/FaqItem';
import { LoadingState } from '@/components/library/LoadingState';
import { TopBar } from '@/components/library/TopBar';
import { parseSections } from '@/lib/contentSections';
import { useNav } from '@/nav/nav';
import type { ScreenProps } from '../registry';
import s from './more.module.css';

type LegalKind = 'terms' | 'privacy';
const FALLBACK_TITLE: Record<LegalKind, string> = { terms: 'قوانین و مقررات', privacy: 'حریم خصوصی' };

/** Terms / privacy (screen-specs §6 legal): GET /content/{kind}, sections as an accordion. Draft text. */
export function LegalScreen({ route }: ScreenProps) {
  const back = useNav((st) => st.back);
  const kind: LegalKind = route.params.kind === 'privacy' ? 'privacy' : 'terms';
  const data = useApi(
    () => orElse(unwrap(api.GET('/content/{key}', { params: { path: { key: kind } } })), [404], {}),
    [kind],
  );
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const title = (data.status === 'success' && data.data.title) || FALLBACK_TITLE[kind];

  const body = () => {
    if (data.status === 'loading') return <LoadingState variant="list" />;
    if (data.status === 'error') return <ErrorState onRetry={data.reload} />;
    if (!data.data.body)
      return <EmptyState art="dk-cafe" title="به‌زودی" text="متن این صفحه به‌زودی منتشر می‌شود." />;
    const { lead, sections } = parseSections(data.data.body ?? '');
    return (
      <>
        <p className={s.note}>متن پیش‌نویس است و پس از بازبینی حقوقی نهایی می‌شود.</p>
        {lead ? <p className={s.desc}>{lead}</p> : null}
        {sections.map((sec, i) => (
          <FaqItem
            key={sec.title}
            q={sec.title}
            a={sec.text}
            open={openIdx === i}
            onToggle={() => setOpenIdx(openIdx === i ? null : i)}
          />
        ))}
      </>
    );
  };

  return (
    <div className={s.page}>
      <TopBar level={1} title={title} onBack={() => back()} />
      <div className={s.body}>{body()}</div>
    </div>
  );
}
