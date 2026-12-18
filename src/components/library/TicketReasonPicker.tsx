import { useId } from 'react';
import { SelectCard } from './SelectCard';
import s from './Support.module.css';

export interface TicketReasonView {
  code: string;
  label: string;
}

/** Ticket reasons from the server (`/support/reasons`, admin data, D-212) as a radio group. */
export function TicketReasonPicker({
  reasons,
  value,
  onChange,
  label = 'موضوع',
}: {
  reasons: TicketReasonView[];
  value: string;
  onChange: (code: string) => void;
  label?: string;
}) {
  const id = useId();
  return (
    <div className={s.composer}>
      <span id={id} className={s.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className={s.radios}>
        {reasons.map((r) => (
          <SelectCard
            key={r.code}
            radio
            title={r.label}
            selected={value === r.code}
            onPick={() => onChange(r.code)}
          />
        ))}
      </div>
    </div>
  );
}
