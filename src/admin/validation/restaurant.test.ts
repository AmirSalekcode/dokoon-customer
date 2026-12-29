import { commissionSchema, deliveryFormSchema } from './restaurant';

describe('commission', () => {
  it.each([
    ['', null],
    ['12', 12],
    ['۱۲٫۵', 12.5],
    ['0', 0],
    ['100', 100],
    ['100.0', 100],
  ])('accepts %s', (input, out) => {
    expect(commissionSchema.parse(input)).toBe(out);
  });
  it.each(['101', '100.1', '-1', '12.55', 'abc', '1e2', '1000'])('rejects %s', (input) => {
    expect(commissionSchema.safeParse(input).success).toBe(false);
  });
});

describe('delivery form (§6.A)', () => {
  it('Dokoon courier needs nothing else', () => {
    expect(deliveryFormSchema.parse({ deliveryProvider: 'LOGHMECHI' })).toEqual({
      deliveryProvider: 'LOGHMECHI',
    });
  });
  it('restaurant courier requires fee and area', () => {
    expect(deliveryFormSchema.safeParse({ deliveryProvider: 'RESTAURANT' }).success).toBe(false);
    expect(
      deliveryFormSchema.safeParse({
        deliveryProvider: 'RESTAURANT',
        ownCourierFee: '',
        ownCourierRadiusKm: '3',
      }).success,
    ).toBe(false);
    expect(
      deliveryFormSchema.safeParse({
        deliveryProvider: 'RESTAURANT',
        ownCourierFee: '۱۵۰۰۰',
        ownCourierRadiusKm: '0',
      }).success,
    ).toBe(false);
    expect(
      deliveryFormSchema.parse({
        deliveryProvider: 'RESTAURANT',
        ownCourierFee: '۱۵۰۰۰',
        ownCourierRadiusKm: '۲٫۵',
      }),
    ).toEqual({ deliveryProvider: 'RESTAURANT', ownCourierFee: 15000, ownCourierRadiusKm: 2.5 });
  });
});
