import { Fragment } from 'react';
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

/** Plain server text (D-154): «## » lines become headings, every other line a paragraph. No HTML. */
export function ContentBody({ body }: { body: string }) {
  const { lead, sections } = parseSections(body);
  return (
    <>
      {paragraphs(lead)}
      {sections.map((section, i) => (
        <Fragment key={i}>
          <h2 className={s.heading}>{section.title}</h2>
          {paragraphs(section.text)}
        </Fragment>
      ))}
    </>
  );
}
