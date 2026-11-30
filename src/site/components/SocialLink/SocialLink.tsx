import { SocialCard, type SocialCardProps } from '@/components/library/SocialCard';
import { safeUrl } from '@/site/lib/safeUrl';

export type SocialLinkProps = Omit<SocialCardProps, 'onOpen' | 'href'> & { href: string };

/** The shared SocialCard as an outgoing link; nothing without a safe address. */
export function SocialLink({ href, ...card }: SocialLinkProps) {
  const safe = safeUrl(href);
  return safe ? <SocialCard {...card} href={safe} /> : null;
}
