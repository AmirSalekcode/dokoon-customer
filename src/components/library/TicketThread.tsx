import { safeImageUrl } from '@/lib/support';
import { toFaDigits } from '@/lib/format';
import s from './Support.module.css';
import { BRAND } from '@/brand';

export interface TicketMessageView {
  id: string;
  author: 'me' | 'support';
  /** Plain text from the server: rendered as text, never as HTML (XSS-safe). */
  text: string;
  createdAt: string;
  attachments?: { id: string; url: string }[];
}

const timeFmt = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Tehran',
});
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : timeFmt.format(d);
};

/** Ticket conversation (D-212): user and support messages with photos. No live chat. */
export function TicketThread({ messages }: { messages: TicketMessageView[] }) {
  return (
    <ol className={s.thread} aria-label="پیام‌ها">
      {messages.map((m) => {
        const photos = (m.attachments ?? [])
          .map((a) => ({ id: a.id, url: safeImageUrl(a.url) }))
          .filter((a): a is { id: string; url: string } => !!a.url);
        return (
          <li key={m.id} className={[s.msg, m.author === 'me' ? s.me : s.them].join(' ')}>
            <span className={s.msgHead}>
              <b>{m.author === 'me' ? 'شما' : `پشتیبانی ${BRAND.name}`}</b>
              <time dateTime={m.createdAt}>{when(m.createdAt)}</time>
            </span>
            <p className={s.text}>{m.text}</p>
            {photos.length ? (
              <ul className={s.photos} aria-label="عکس‌های پیام">
                {photos.map((a, i) => (
                  <li key={a.id} className={s.photo}>
                    <img
                      src={a.url}
                      alt={`عکس ${toFaDigits(i + 1)}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
