import type { MouseEventHandler, ReactNode } from 'react';
import { safeUrl } from '@/site/lib/safeUrl';
import s from './CtaButton.module.css';

export interface CtaButtonProps {
  children: ReactNode;
  /** Renders a link. An unsafe address renders a disabled button instead. */
  href?: string;
  onClick?: MouseEventHandler;
  tone?: 'primary' | 'white' | 'dark' | 'soft' | 'ghost';
  size?: 'md' | 'lg';
  disabled?: boolean;
}

/** Call-to-action pill of the public site. */
export function CtaButton({
  children,
  href,
  onClick,
  tone = 'primary',
  size = 'md',
  disabled,
}: CtaButtonProps) {
  const link = safeUrl(href);
  const props = { className: s.cta, 'data-tone': tone, 'data-size': size };
  if (link && !disabled) {
    return (
      <a {...props} href={link} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <button {...props} type="button" onClick={onClick} disabled={disabled || (!!href && !link)}>
      {children}
    </button>
  );
}
