import type { ReactNode } from 'react';
import { PageContainer } from '../PageContainer/PageContainer';
import styles from './Section.module.css';

export interface SectionProps {
  children: ReactNode;
  id?: string;
  /** Id of the section's heading; it names the region. */
  labelledBy?: string;
  /** `surface` paints a full-width band behind the section. */
  tone?: 'page' | 'surface';
}

/** One block of a site page: full-width background, content inside the page container (KAN-129). */
export function Section({ children, id, labelledBy, tone = 'page' }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={tone === 'surface' ? `${styles.section} ${styles.surface}` : styles.section}
    >
      <PageContainer>{children}</PageContainer>
    </section>
  );
}
