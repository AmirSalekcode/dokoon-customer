import { PaymentTabs } from './PaymentTabs';
import s from './payments.module.css';
import { PAYMENT_RULES, RULES_NOTE } from './rules';

/** «قوانین حالت‌های پرداخت»: every payment state and mismatch has one defined duty. Static data, text only. */
export default function PaymentRulesPage() {
  return (
    <section className={s.page}>
      <PaymentTabs current="paymentRules" />
      <p className={s.sub}>هر اتفاقی در پرداخت درگاه یک تکلیف مشخص دارد.</p>
      <p className={s.notice}>{RULES_NOTE}</p>
      <div className={s.grid}>
        {PAYMENT_RULES.map((sec, i) => (
          <section key={sec.heading} className={s.card} aria-labelledby={`rules-${i}`}>
            <h3 id={`rules-${i}`}>{sec.heading}</h3>
            <dl className={s.rules}>
              {sec.rows.map((r) => (
                <div key={r.title}>
                  <dt>{r.title}</dt>
                  <dd>{r.text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </section>
  );
}
