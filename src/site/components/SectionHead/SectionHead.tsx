import s from './SectionHead.module.css';

export interface SectionHeadProps {
  title: string;
  /** Id of the heading, to name the surrounding `Section`. */
  id?: string;
  eyebrow?: string;
  text?: string;
}

/** Centred heading block above a page section. */
export function SectionHead({ title, id, eyebrow, text }: SectionHeadProps) {
  return (
    <div className={s.head}>
      {eyebrow ? <span className={s.eyebrow}>{eyebrow}</span> : null}
      <h2 id={id} className={s.title}>
        {title}
      </h2>
      {text ? <p className={s.text}>{text}</p> : null}
    </div>
  );
}
