// Local backend only: Persian sample data in place of the backend's few English development rows, so every
// screen has something real to read. Run after the backend's scripts/seed-dev.sh; running it again is safe:
//   node scripts/backend/demo-fa.mjs            (--print shows the SQL)
// The rows follow the backend's own rules (Food, OptionGroup, FoodDiscount, PersianText, FoodReview); check()
// stops the load when one is broken. Ratings are never typed in: they come from the review rows.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { CUSTOMERS, OPTIONS, RESTAURANTS } from './demo-fa.data.mjs';

const load = async (path) =>
  (
    await runnerImport(path, {
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
    })
  ).module;
const design = await load('/src/mocks/data.ts');
const { BRAND: brand } = await load('/src/brand/index.ts');

const check = (ok, what) => {
  if (!ok) throw new Error(`demo-fa: ${what}`);
};
const q = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
const uuid = (key) => {
  const h = createHash('sha256').update(`demo-fa:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-7${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const seeded = (tail) => `019b0000-0000-7000-8000-00000000${tail}`;
/** PersianText.Normalize for the letters used here. */
const normal = (s) =>
  s
    .replace(/[\u0640\u064b-\u065f]/g, '')
    .replace(/[\u200c\s]+/g, ' ')
    .replace(/[أإ]/g, 'ا')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .toLowerCase()
    .trim();

const CITY = seeded('0001');
const sql = ['BEGIN;'];
/** Insert, or bring an existing row to the same values. */
const put = (table, row, key = 'id') => {
  const cols = Object.keys(row);
  const rest = cols.filter((c) => c !== key && c !== 'created_at');
  sql.push(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${Object.values(row).join(', ')}) ON CONFLICT (${key}) DO UPDATE SET ${rest.map((c) => `${c}=excluded.${c}`).join(', ')};`,
  );
};

// ── categories of the home page ──
const CUISINES = [
  ['iranian', 'ایرانی', seeded('1001')],
  ['pizza', 'پیتزا', seeded('1002')],
  ['fastfood', 'فست‌فود', seeded('1003')],
  ['cafe', 'کافه', uuid('cuisine/cafe')],
  ['dessert', 'شیرینی و دسر', uuid('cuisine/dessert')],
  ['salad', 'سالاد و سبک', uuid('cuisine/salad')],
];
const cuisineId = Object.fromEntries(CUISINES.map(([slug, , id]) => [slug, id]));
CUISINES.forEach(([slug, title, id], i) =>
  put('catalog.cuisines', { id: q(id), slug: q(slug), title: q(title), sort: i + 1, is_active: true }),
);

// ── customers who wrote the reviews ──
CUSTOMERS.forEach((name, i) => {
  const id = uuid(`customer/${i}`);
  const phone = `0911000700${i}`;
  put('identity.users', { id: q(id), phone: q(phone), status: q('Active'), created_at: 'now()' });
  put('customers.profiles', {
    id: q(id),
    name: q(name),
    city_id: q(CITY),
    referral_code: q(`DEMOFA${i}`),
    created_at: 'now()',
  });
});

const groupsOf = (key, food) => {
  const groups = (food.options ?? []).map((name) => {
    const g = OPTIONS[name];
    check(g.title.length <= 40 && g.items.length <= 20 && g.max >= 1, `group ${name}`);
    check(g.max <= Math.min(8, g.items.length), `max of ${name}`);
    return {
      Id: uuid(`${key}/${name}`),
      Title: g.title,
      Required: g.required,
      Max: g.max,
      Options: g.items.map(([title, price], i) => {
        check(title.length <= 40 && price >= 0, `option ${title}`);
        return { Id: uuid(`${key}/${name}/${i}`), Name: title, Price: price, Available: true };
      }),
    };
  });
  check(groups.length <= 10, `groups of ${key}`);
  return JSON.stringify(groups);
};

const keepFoods = [];
RESTAURANTS.forEach((r, ri) => {
  const old = ri < 3; // the backend's own three restaurants keep their ids, owners and orders
  const id = old ? seeded(`200${ri + 1}`) : uuid(`restaurant/${r.key}`);
  const manager = old ? seeded(`300${ri + 1}`) : uuid(`manager/${r.key}`);
  check(r.name.length <= 80 && r.sub.length <= 80 && r.eta[0] < r.eta[1], `restaurant ${r.key}`);
  if (!old)
    put('identity.users', {
      id: q(manager),
      phone: q(`0912000700${ri}`),
      status: q('Active'),
      created_at: 'now()',
    });
  const days = Array.from({ length: 7 }, (_, Day) => ({
    To: `${r.hours[1]}:00`,
    Day,
    From: `${r.hours[0]}:00`,
    Open: true,
  }));
  put('catalog.restaurants', {
    id: q(id),
    manager_user_id: q(manager),
    city_id: q(CITY),
    name: q(r.name),
    search_text: q(normal(`${r.name} ${r.sub}`)),
    sub: q(r.sub),
    address_text: q(r.address),
    lat: r.at[0],
    lng: r.at[1],
    status: q('Active'),
    is_open_switch: r.open !== false,
    allow_cash: r.cash !== false,
    allow_extras: true,
    eta_min: r.eta[0],
    eta_max: r.eta[1],
    delivery_fee: r.fee,
    min_order: 0,
    commission_percent: 12,
    rating: 0,
    review_count: 0,
    tags: q('{}'),
    weekly_hours: q(JSON.stringify(days)),
    created_at: 'now()',
    default_courier: q('own'),
    fallback_to_loghmechi: false,
    own_courier_fee: r.fee,
    own_courier_radius_km: 5,
  });
  sql.push(`DELETE FROM catalog.restaurant_cuisines WHERE restaurant_id=${q(id)};`);
  r.cuisines.forEach((c) => {
    check(cuisineId[c], `cuisine ${c}`);
    sql.push(
      `INSERT INTO catalog.restaurant_cuisines (restaurant_id, cuisine_id) VALUES (${q(id)}, ${q(cuisineId[c])});`,
    );
  });

  r.menu.forEach(([label, foods], ci) => {
    check(label.length <= 40, `category ${label}`);
    const cat = old && ci === 0 ? seeded(`400${ri + 1}`) : uuid(`category/${r.key}/${ci}`);
    put('catalog.menu_categories', {
      id: q(cat),
      restaurant_id: q(id),
      label: q(label),
      sort: ci + 1,
      created_at: 'now()',
    });
    foods.forEach((f, fi) => {
      const key = `${r.key}/${ci}/${fi}`;
      const food = old && ci === 0 && fi === 0 ? seeded(`500${ri + 1}`) : uuid(`food/${key}`);
      keepFoods.push(food);
      check(f.name.length >= 2 && f.name.length <= 80 && f.desc.length <= 300, `food ${f.name}`);
      check(Number.isInteger(f.price) && f.price >= 1 && f.price <= 100_000_000, `price of ${f.name}`);
      const off = f.off && Math.round((f.price * (100 - f.off)) / 100 / 1000) * 1000;
      if (off) {
        const percent = Math.floor(((f.price - off) * 100) / f.price);
        check(off < f.price && percent >= 1 && percent <= 90, `discount of ${f.name}`);
      }
      put('catalog.foods', {
        id: q(food),
        restaurant_id: q(id),
        category_id: q(cat),
        name: q(f.name),
        search_text: q(normal(f.name)),
        description: q(f.desc),
        price: f.price,
        discount_price: off || 'null',
        discount_label: off ? q(f.festival ? 'Festival' : 'Special') : 'null',
        discount_ends_at: off && f.festival ? "now() + interval '14 days'" : 'null',
        available: f.available !== false,
        option_groups: q(groupsOf(key, f)),
        photo_status: q('None'),
        created_at: 'now()',
        updated_at: 'now()',
      });
      (f.reviews ?? []).forEach(([who, stars, text], n) => {
        check(CUSTOMERS[who] && stars >= 1 && stars <= 5, `review of ${f.name}`);
        put('reviews.food_reviews', {
          id: q(uuid(`review/${key}/${who}`)),
          food_id: q(food),
          restaurant_id: q(id),
          user_id: q(uuid(`customer/${who}`)),
          author_name: q(CUSTOMERS[who]),
          stars,
          text: q(text),
          status: q('Approved'),
          flags: q('{}'),
          created_at: `now() - interval '${n * 3 + 1} days'`,
        });
      });
    });
  });
});

// ── ratings, counted from the approved reviews ──
sql.push(
  `INSERT INTO reviews.food_review_stats (food_id, count, sum, s1, s2, s3, s4, s5, revision)
   SELECT food_id, count(*), sum(stars), count(*) FILTER (WHERE stars=1), count(*) FILTER (WHERE stars=2),
          count(*) FILTER (WHERE stars=3), count(*) FILTER (WHERE stars=4), count(*) FILTER (WHERE stars=5), 1
   FROM reviews.food_reviews WHERE status='Approved' GROUP BY food_id
   ON CONFLICT (food_id) DO UPDATE SET count=excluded.count, sum=excluded.sum, s1=excluded.s1, s2=excluded.s2,
     s3=excluded.s3, s4=excluded.s4, s5=excluded.s5, revision=food_review_stats.revision+1;`,
  `UPDATE catalog.foods f SET rating=s.sum::double precision/s.count, review_count=s.count, food_rating_revision=s.revision
   FROM reviews.food_review_stats s WHERE s.food_id=f.id AND s.count > 0;`,
  `UPDATE catalog.restaurants r SET rating=s.avg, review_count=s.n
   FROM (SELECT restaurant_id, avg(stars)::double precision AS avg, count(*) AS n FROM reviews.food_reviews
         WHERE status='Approved' GROUP BY restaurant_id) s WHERE s.restaurant_id=r.id;`,
);

// ── the English names the development seed wrote into people, fleets and past orders ──
const rename = (table, column, pairs) =>
  Object.entries(pairs).forEach(([from, to]) =>
    sql.push(`UPDATE ${table} SET ${column}=${q(to)} WHERE ${column}=${q(from)};`),
  );
rename('ordering.orders', 'recipient_name', { 'Seed Customer': 'سارا محمدی', Test: 'رضا کریمی' });
const STREETS = {
  'Seed street 1, Nain': 'نایین، خیابان امام خمینی، کوچه‌ی ۱',
  'Test street 1': 'نایین، بلوار معلم، کوچه‌ی ۱',
};
rename('ordering.orders', 'address_title', { Home: 'خانه' });
rename('ordering.orders', 'address_full_text', STREETS);
rename('customers.addresses', 'title', { Home: 'خانه' });
rename('customers.addresses', 'full_text', STREETS);
rename('ordering.orders', 'restaurant_name', {
  'Pars Grill': RESTAURANTS[0].name,
  'Azadi Pizza': RESTAURANTS[1].name,
  'Central Deli': RESTAURANTS[2].name,
});
rename('ordering.order_lines', 'title', {
  'Koobideh plate': RESTAURANTS[0].menu[0][1][0].name,
  'Mushroom pizza': RESTAURANTS[1].menu[0][1][0].name,
  'Chicken sandwich': RESTAURANTS[2].menu[0][1][0].name,
});
rename('onboarding.fleets', 'name', {
  'Dev Taxi': 'ناوگان آزمایشی نایین',
  'Dev Motor Team': 'گروه موتوری آزمایشی',
  'Dev Paused Fleet': 'ناوگان متوقف‌شده',
});
const COURIERS = {
  'Dev Courier 01': 'پیک نمونه ۱',
  'Dev Courier 02': 'پیک نمونه ۲',
  'Dev Courier 03': 'پیک نمونه ۳',
  'Dev Courier 04': 'پیک نمونه ۴',
  'Dev Courier 05': 'پیک نمونه ۵',
  'Dev Driver 11': 'پیک ناوگان ۱۱',
  'Dev Driver 12': 'پیک ناوگان ۱۲',
  'Dev Driver 21': 'پیک ناوگان ۲۱',
  'Dev Driver 31': 'پیک ناوگان ۳۱',
};
rename('onboarding.couriers', 'name', COURIERS);
rename('ordering.orders', 'courier_name', COURIERS);

// ── offers ──
const first = (n) => q(`{${seeded(`200${n}`)}}`);
sql.push(
  `UPDATE promotions.campaigns SET title=${q(`به ${brand.name} خوش آمدید`)}, text='از رستوران‌های شهر خودتان سفارش بدهید.', badge_text='پیشنهاد ویژه', badge_tone='amber', image_url='', restaurant_ids=${first(1)} WHERE id='${seeded('9011')}';`,
  `UPDATE promotions.campaigns SET title='پیشنهاد ناهار', text='منوی ناهار رستوران‌ها را ببینید.', image_url='', restaurant_ids=${first(2)} WHERE id='${seeded('9012')}';`,
  `UPDATE promotions.promo_codes SET title='تخفیف اولین سفارش', sub='۲۰٪ تا سقف ۵۰٬۰۰۰ تومان', badge='۲۰٪' WHERE code='WELCOME';`,
  `UPDATE promotions.promo_codes SET title='۳۰٬۰۰۰ تومان تخفیف', sub='برای خرید بالای ۱۵۰٬۰۰۰ تومان', badge='۳۰٬۰۰۰' WHERE code='FIX30';`,
  `UPDATE promotions.promo_codes SET title='۱۰٪ تخفیف این رستوران', sub='روی همه‌ی غذاها', badge='۱۰٪' WHERE code='REST1';`,
);

// ── texts of the support and about pages (the design's drafts) ──
design.supportInfo.faqs.forEach((f, i) =>
  put('content.faqs', {
    id: q(uuid(`faq/${i}`)),
    sort_order: i + 1,
    is_active: true,
    question: q(f.q),
    answer: q(f.a),
  }),
);
[
  ['phone', 'تماس تلفنی با پشتیبانی', '03100000000'],
  ['email', 'ایمیل پشتیبانی', 'support@example.com'],
  ['hours', 'ساعت پاسخ‌گویی', 'همه‌ی روزها از ۹ صبح تا ۱۱ شب'],
].forEach(([kind, title, value], i) =>
  put('content.support_contacts', {
    id: q(uuid(`contact/${kind}`)),
    kind: q(kind),
    title: q(title),
    value: q(value),
    sort_order: i + 1,
  }),
);
['اینستاگرام', 'تلگرام'].forEach((title, i) =>
  put('content.social_links', {
    id: q(uuid(`social/${i}`)),
    title: q(title),
    handle: q('@example'),
    url: q('https://example.com/'),
    sort_order: i + 1,
  }),
);
for (const key of ['about', 'terms', 'privacy']) {
  const name = key[0].toUpperCase() + key.slice(1);
  const { title, body } = design.content[key];
  sql.push(
    `INSERT INTO content.content_pages (id, key, title, body, version, published_at) SELECT ${q(uuid(key))}, '${name}', ${q(title)}, ${q(body)}, 'demo', now() WHERE NOT EXISTS (SELECT 1 FROM content.content_pages WHERE key='${name}');`,
  );
}
sql.push('COMMIT;');

if (process.argv.includes('--print')) process.stdout.write(sql.join('\n'));
else {
  const args = ['exec', '-i', 'dokoon-postgis-1', 'psql', '-U', 'postgres', 'dokoon', '-q'];
  const run = spawnSync('docker', [...args, '-v', 'ON_ERROR_STOP=1'], {
    input: sql.join('\n'),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  process.exitCode = run.status ?? 1;
  if (!process.exitCode)
    console.log(`Loaded ${RESTAURANTS.length} restaurants and ${keepFoods.length} foods`);
}
