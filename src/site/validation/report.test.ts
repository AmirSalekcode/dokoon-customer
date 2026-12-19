import { describe, expect, it } from 'vitest';
import { validateCancel } from './report';

// KAN-155 (S7.1): the cancel form's rules (the report form became a ticket, D-228).

describe('validateCancel', () => {
  it('needs a reason; «other» needs a text', () => {
    expect(validateCancel({ reasonId: '', text: '' }).ok).toBe(false);
    expect(validateCancel({ reasonId: 'other', text: 'ا' }).ok).toBe(false);
    expect(validateCancel({ reasonId: 'other', text: ' عوض شد ' })).toEqual({
      ok: true,
      body: { reasonId: 'other', text: 'عوض شد' },
    });
    expect(validateCancel({ reasonId: 'mistake', text: '' })).toEqual({
      ok: true,
      body: { reasonId: 'mistake' },
    });
  });
});
