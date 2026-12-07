import { Fragment, useId, useState } from 'react';
import { Icon } from '@/components/primitives/Icon';
import { parseSections } from '@/lib/contentSections';
import s from './static.module.css';

const paragraphs = (text: string) =>
  text
    .split('\n')
    .filter(Boolean)
    .map((line, i) => (
      <p key={i} className={s.text}>
        {line}
      </p>
    ));

/** One «## » section as the design's accordion (KAN-189): the heading holds the toggle button. */
function Section({ title, text }: { title: string; text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className={s.acc} data-open={open || undefined}>
      <h2 className={s.accHead}>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span>{title}</span>
          <Icon name="forward" size={20} className={s.accIcon} />
        </button>
      </h2>
      <div id={id} className={s.accBody} hidden={!open}>
        {paragraphs(text)}
      </div>
    </div>
  );
}

/**
 * Plain server text (D-154): «## » lines become headings, every other line a paragraph. No HTML. With
 * `accordion` (legal pages, design parity KAN-189) each section opens under its heading.
 */
export function ContentBody({ body, accordion }: { body: string; accordion?: boolean }) {
  const { lead, sections } = parseSections(body);
  return (
    <>
      {paragraphs(lead)}
      {sections.map((section, i) =>
        accordion ? (
          <Section key={i} title={section.title} text={section.text} />
        ) : (
          <Fragment key={i}>
            <h2 className={s.heading}>{section.title}</h2>
            {paragraphs(section.text)}
          </Fragment>
        ),
      )}
    </>
  );
}
