import { ContactRow, type ContactRowProps } from '@/components/library/ContactRow';
import { safeUrl } from '@/site/lib/safeUrl';

/** The shared ContactRow named by its visible text (KAN-177); nothing without a safe address. */
export function ContactLink({ href, ...row }: ContactRowProps) {
  const safe = safeUrl(href);
  return safe ? <ContactRow {...row} href={safe} nameFromContent /> : null;
}
