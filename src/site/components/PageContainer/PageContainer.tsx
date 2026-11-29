import type { ReactNode } from 'react';
import styles from './PageContainer.module.css';

/** The site's centred column: max width and side gutters per breakpoint (KAN-129). */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-container className={className ? `${styles.container} ${className}` : styles.container}>
      {children}
    </div>
  );
}
