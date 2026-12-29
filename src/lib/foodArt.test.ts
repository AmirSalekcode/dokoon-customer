import { describe, expect, it } from 'vitest';
import { foodArt } from './foodArt';

describe('drawing of something without a picture', () => {
  it.each([
    ['چلوکباب کوبیده', 'dk-chelo'],
    ['کباب‌سرای نقش‌جهان', 'dk-kebab'],
    ['پیتزا مخصوص', 'dk-pizza'],
    ['چیزبرگر', 'dk-burger'],
    ['سیب‌زمینی سرخ‌کرده', 'dk-fries'],
    ['قورمه‌سبزی', 'dk-stew'],
    ['کافه گلستان', 'dk-cafe'],
    ['نوشابه', 'dk-drink'],
    ['Azadi Pizza', 'dk-pizza'],
    ['Pars Grill', 'dk-kebab'],
  ])('%s → %s', (name, art) => expect(foodArt(name)).toBe(art));

  it('has no guess for a name that says nothing', () => {
    expect(foodArt('رستوران پارس')).toBeNull();
    expect(foodArt(undefined)).toBeNull();
  });
});
