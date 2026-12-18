import { TICKET_STATUS_LABEL, type TicketStatus } from '@/lib/support';
import { toFaDigits } from '@/lib/format';
import s from './Support.module.css';

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <span className={[s.st, s[status]].join(' ')}>{TICKET_STATUS_LABEL[status]}</span>;
}

export interface TicketRowData {
  number: string;
  reasonLabel?: string;
  status: TicketStatus;
  orderNumber?: string | null;
  lastMessagePreview?: string;
  unread?: boolean;
}

/** One ticket in «تیکت‌های من»: number, reason, status, order, last message, unread answer. */
export function TicketRow({ ticket: t, onOpen }: { ticket: TicketRowData; onOpen: () => void }) {
  return (
    <button type="button" className={s.row} onClick={onOpen}>
      <span className={s.rowTop}>
        <b>
          {t.unread ? <span className={s.dot} aria-hidden="true" /> : null}
          {`تیکت ${toFaDigits(t.number)}`}
          {t.unread ? <span className="visually-hidden">، پاسخ تازه</span> : null}
        </b>
        <TicketStatusBadge status={t.status} />
      </span>
      <span className={s.rowMeta}>
        {[t.reasonLabel, t.orderNumber ? `سفارش ${toFaDigits(t.orderNumber)}` : '']
          .filter(Boolean)
          .join(' · ')}
      </span>
      {t.lastMessagePreview ? <span className={s.preview}>{t.lastMessagePreview}</span> : null}
    </button>
  );
}
