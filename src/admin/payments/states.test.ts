import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { mockPayments, resetPaymentsMock } from '../mocks/payments';
import {
  ACTION_LABEL,
  cardText,
  isMaskedCard,
  MISMATCH_LABEL,
  PAYMENT_STATE_ORDER,
  PAYMENT_STATES,
} from './states';

const doc = parse(
  readFileSync(path.resolve(import.meta.dirname, '../../../contract/dokoon-admin-openapi.yaml'), 'utf8'),
) as {
  components: {
    schemas: Record<
      string,
      {
        enum?: string[];
        properties?: Record<string, unknown>;
        allOf?: { properties?: Record<string, unknown> }[];
      }
    >;
  };
};

describe('payment state map', () => {
  it('has exactly the seven contract states, each with a label, a tone and a hint', () => {
    expect([...PAYMENT_STATE_ORDER].sort()).toEqual(
      [...(doc.components.schemas.PaymentState.enum ?? [])].sort(),
    );
    expect(PAYMENT_STATE_ORDER).toHaveLength(7);
    for (const s of PAYMENT_STATE_ORDER) {
      expect(PAYMENT_STATES[s].label).not.toBe('');
      expect(PAYMENT_STATES[s].hint).not.toBe('');
      expect(['ink', 'red']).toContain(PAYMENT_STATES[s].tone);
    }
  });
  it('covers every mismatch type and server action of the contract', () => {
    expect(Object.keys(MISMATCH_LABEL).sort()).toEqual(
      [...(doc.components.schemas.PaymentMismatchType.enum ?? [])].sort(),
    );
    expect(Object.keys(ACTION_LABEL).sort()).toEqual(
      [...(doc.components.schemas.PaymentAction.enum ?? [])].sort(),
    );
  });
});

describe('no full card number (card-to-card does not exist)', () => {
  const props = (name: string) => {
    const sc = doc.components.schemas[name];
    return Object.keys(
      sc.properties ?? sc.allOf?.flatMap((x) => Object.keys(x.properties ?? {})) ?? {},
    ).concat((sc.allOf ?? []).flatMap((x) => Object.keys(x.properties ?? {})));
  };
  it('the Payment types have no PAN-like field', () => {
    for (const name of ['Payment', 'PaymentDetail', 'InquiryResult'])
      for (const k of props(name)) expect(k).not.toMatch(/pan|cardNumber|fullCard|cvv|expiry|sheba|iban/i);
    expect(props('Payment')).toContain('cardMasked');
  });
  it('every fixture card is masked and no 13+ digit run exists anywhere in a payment', () => {
    resetPaymentsMock();
    for (const p of mockPayments()) {
      if (p.cardMasked) expect(isMaskedCard(p.cardMasked)).toBe(true);
      expect(JSON.stringify(p).replace(/[\s-]/g, '')).not.toMatch(/\d{13,}/);
    }
    expect(isMaskedCard('6219861012341102')).toBe(false);
  });
  it('card text is bank + masked number only', () => {
    expect(cardText({ bank: 'سامان', cardMasked: '6219 86•• •••• 1102' })).toBe(
      '6219 86•• •••• 1102 · سامان',
    );
    expect(cardText({ bank: null, cardMasked: null })).toBe('—');
  });
});
