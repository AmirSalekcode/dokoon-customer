import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatNumber } from '@/lib/format';
import { CtaButton } from '../CtaButton/CtaButton';
import s from './InstallGuide.module.css';

export interface Guide {
  id: string;
  label: string;
  steps: { title: string; text: string }[];
  note?: string;
  /** File fingerprint shown left to right. */
  checksum?: string;
  links?: { label: string; href: string }[];
}

export interface InstallGuideProps {
  guides: Guide[];
  /** Accessible name of the tab list. */
  label: string;
}

/** Install instructions, one tab per way of installing. */
export function InstallGuide({ guides, label }: InstallGuideProps) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const guide = guides[selected] ?? guides[0];
  if (!guide) return null;

  // Right to left: the left arrow goes to the next tab.
  const move = (e: KeyboardEvent, from: number) => {
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (from + step + guides.length) % guides.length;
    setSelected(next);
    tabs.current[next]?.focus();
  };

  return (
    <div className={s.guide}>
      <div className={s.tabs} role="tablist" aria-label={label}>
        {guides.map((g, i) => (
          <button
            key={g.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-${g.id}`}
            aria-selected={g === guide}
            aria-controls={`${id}-panel`}
            tabIndex={g === guide ? 0 : -1}
            className={s.tab}
            onClick={() => setSelected(i)}
            onKeyDown={(e) => move(e, i)}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className={s.panel} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${guide.id}`}>
        <ol className={s.steps}>
          {guide.steps.map((step, i) => (
            <li key={step.title} className={s.step}>
              <span className={s.number} aria-hidden="true">
                {formatNumber(i + 1)}
              </span>
              <div>
                <b>{step.title}</b>
                <div className={s.text}>{step.text}</div>
              </div>
            </li>
          ))}
        </ol>
        {guide.note ? <p className={s.note}>{guide.note}</p> : null}
        {guide.checksum ? (
          <code className={s.checksum} dir="ltr">
            {guide.checksum}
          </code>
        ) : null}
        {guide.links?.length ? (
          <div className={s.links}>
            {guide.links.map((l) => (
              <CtaButton key={l.href} href={l.href}>
                {l.label}
              </CtaButton>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
