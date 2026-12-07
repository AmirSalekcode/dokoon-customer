import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatNumber } from '@/lib/format';
import { safeUrl } from '@/site/lib/safeUrl';
import { SECTION_EVENT } from '../../router/section';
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
  /** Download ways shown as tiles above the steps; one without a link is marked «به‌زودی». */
  ways?: { label: string; sub?: string; href?: string }[];
}

export interface InstallGuideProps {
  guides: Guide[];
  /** Accessible name of the tab list. */
  label: string;
  /**
   * Section id prefix: each tab gets the id `${anchor}-${guide.id}`, so a link to `/#install-ios`
   * scrolls to the guide and opens that tab (KAN-198).
   */
  anchor?: string;
}

/** Install instructions, one tab per way of installing. */
export function InstallGuide({ guides, label, anchor }: InstallGuideProps) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const tabId = (g: Guide) => (anchor ? `${anchor}-${g.id}` : `${id}-${g.id}`);

  useEffect(() => {
    if (!anchor) return;
    const open = (e: Event) => {
      const at = guides.findIndex((g) => `${anchor}-${g.id}` === (e as CustomEvent<string>).detail);
      if (at >= 0) setSelected(at);
    };
    window.addEventListener(SECTION_EVENT, open);
    return () => window.removeEventListener(SECTION_EVENT, open);
  }, [anchor, guides]);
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
            id={tabId(g)}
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
      <div className={s.panel} role="tabpanel" id={`${id}-panel`} aria-labelledby={tabId(guide)}>
        {guide.ways?.length ? (
          <ul className={s.ways}>
            {guide.ways.map((w) => {
              const href = safeUrl(w.href);
              const body = (
                <>
                  <b>{w.label}</b>
                  <small>{href ? w.sub : 'به‌زودی'}</small>
                </>
              );
              return (
                <li key={w.label}>
                  {href ? (
                    <a className={s.way} href={href}>
                      {body}
                    </a>
                  ) : (
                    <span className={s.way} data-soon>
                      {body}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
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
