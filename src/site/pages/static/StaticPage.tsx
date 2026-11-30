import type { ReactNode } from 'react';
import { TopBar } from '@/components/library/TopBar';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back } from '../../router/router';
import s from './static.module.css';

/** Frame of the public pages: back, the page's heading and a readable column. */
export function StaticPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PageContainer>
      <div className={s.page}>
        <TopBar level={1} title={title} onBack={back} />
        {children}
      </div>
    </PageContainer>
  );
}
