import { useState } from 'react';
import { FaqItem } from '@/components/library/FaqItem';
import s from './FaqList.module.css';

export interface Faq {
  q?: string;
  a?: string;
}

/** Complete questions only: the server's fields are optional. */
export const completeFaqs = (faqs: Faq[] | undefined) =>
  (faqs ?? []).flatMap((f) => (f.q && f.a ? [{ q: f.q, a: f.a }] : []));

/** Accordion of questions, one open at a time. */
export function FaqList({ faqs }: { faqs: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className={s.list}>
      {faqs.map((faq) => (
        <FaqItem
          key={faq.q}
          q={faq.q}
          a={faq.a}
          open={open === faq.q}
          onToggle={() => setOpen(open === faq.q ? null : faq.q)}
        />
      ))}
    </div>
  );
}
