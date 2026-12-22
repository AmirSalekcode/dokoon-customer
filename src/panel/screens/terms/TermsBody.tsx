import { parseSections } from '@/lib/contentSections';
import s from './terms.module.css';

/** The server's plain text: «## » lines are headings, every other line a paragraph. No HTML. */
export function TermsBody({ body }: { body: string }) {
  const { lead, sections } = parseSections(body);
  const paras = (text: string) =>
    text
      .split('\n')
      .filter(Boolean)
      .map((l, i) => <p key={i}>{l}</p>);
  return (
    <div className={s.body}>
      {paras(lead)}
      {sections.map((sec) => (
        <section key={sec.title}>
          <h3>{sec.title}</h3>
          {paras(sec.text)}
        </section>
      ))}
    </div>
  );
}
