/**
 * Drawing for a food, restaurant or category without a picture, picked from its name, so a list of them does
 * not show the same drawing everywhere. The first match wins; `null` = nothing fits.
 */
const RULES: [RegExp, string][] = [
  [/نوشابه|نوشیدنی|دوغ|آبمیوه|دلستر|لیموناد|\bdrinks?\b|\bsoda\b|\bjuice\b/i, 'dk-drink'],
  [/قهوه|کافه|چای|لاته|اسپرسو|موکا|\bcoffee\b|\bcaf[eé]\b|\btea\b|\blatte\b/i, 'dk-cafe'],
  [/کیک|دسر|شیرینی|بستنی|شکلات|\bcake\b|\bdesserts?\b|\bice cream\b/i, 'dk-cake'],
  [/پیتزا|\bpizza\b/i, 'dk-pizza'],
  [/سیب\s?‌?زمینی|پیش\s?‌?غذا|\bfries\b|\bstarters?\b/i, 'dk-fries'],
  [/سالاد|سبزیجات|\bsalads?\b/i, 'dk-salad'],
  [
    /برگر|ساندویچ|فست\s?‌?فود|هات\s?‌?داگ|\bburgers?\b|\bsandwich(es)?\b|\bdeli\b|\bfast ?food\b/i,
    'dk-burger',
  ],
  [/خورش|قورمه|قیمه|فسنجان|آبگوشت|دیزی|\bstews?\b/i, 'dk-stew'],
  [/چلو|پلو|ایرانی|سنتی|زرشک|\bpersian\b|\biranian\b/i, 'dk-chelo'],
  [/کباب|جوجه|کوبیده|برگ|گریل|بریان|\bkebabs?\b|\bgrill\b|\bkoobideh\b/i, 'dk-kebab'],
  [/برنج|\brice\b/i, 'dk-rice'],
];

export function foodArt(name?: string | null): string | null {
  return (name && RULES.find(([re]) => re.test(name))?.[1]) || null;
}
