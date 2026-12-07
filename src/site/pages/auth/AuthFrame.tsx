import type { ReactNode } from 'react';
import { Art } from '@/components/primitives/Art';
import { Icon } from '@/components/primitives/Icon';
import { Logo } from '@/components/primitives/Logo';
import { TopBar } from '@/components/library/TopBar';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { authBrand } from '../../content/auth';
import { back } from '../../router/router';
import s from './AuthFrame.module.css';

/**
 * Frame of the sign-in pages (design v2, KAN-195): a dark brand panel with the white wordmark and a
 * narrow form card. Phones get the panel as a band above the card; from 900px they sit side by side.
 */
export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PageContainer>
      <div className={s.page}>
        <TopBar level={1} title={title} onBack={back} />
        <div className={s.split}>
          <aside className={s.brand} aria-label={authBrand.label}>
            <Logo height={44} className={s.logo} />
            <p className={s.slogan}>{authBrand.slogan}</p>
            <ul className={s.perks}>
              {authBrand.perks.map((p) => (
                <li key={p.text}>
                  <span className={s.perkIcon}>
                    <Icon name={p.icon} size={18} />
                  </span>
                  {p.text}
                </li>
              ))}
            </ul>
            <Art src="dk-mix" className={s.art} />
          </aside>
          <div className={s.card}>{children}</div>
        </div>
      </div>
    </PageContainer>
  );
}
