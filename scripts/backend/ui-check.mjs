// Opens the apps against a LOCAL backend (dev servers started with BACKEND_URL) and reports refused API
// calls and script errors:  node scripts/backend/ui-check.mjs <app|all> [screenshot folder]
import { chromium } from '@playwright/test';

const [which = 'all', shots] = process.argv.slice(2);
const CODE = process.env.BACKEND_OTP ?? '1234';
/** Another seeded account (1–3) when one has used up its codes for the hour. */
const N = process.env.BACKEND_ACCOUNT ?? '1';
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700));

async function login(page, phone) {
  await page.getByLabel(/شماره/).first().fill(phone);
  const terms = page.getByRole('checkbox').first();
  if (await terms.count()) await terms.check().catch(() => terms.click());
  await page
    .getByRole('button', { name: /دریافت کد|ارسال کد|ادامه|ورود/ })
    .first()
    .click();
  await page.waitForTimeout(1500);
  const code = page.getByLabel(/کد/).first();
  await code.click();
  await page.keyboard.type(CODE, { delay: 40 });
  await page.waitForTimeout(2500);
}
/** Walks through first-run pages: intro, device permissions, terms, profile name, shift start. */
async function firstRun(page) {
  for (let i = 0; i < 8; i++) {
    const name = page.getByLabel('نام و نام خانوادگی').first();
    if (await name.isVisible().catch(() => false)) await name.fill('کاربر آزمایشی');
    const box = page.getByRole('checkbox', { name: /می‌پذیرم/ }).first();
    if (await box.isVisible().catch(() => false)) await box.check().catch(() => box.click());
    const agree = page.getByRole('switch', { name: /می‌پذیرم/ }).first();
    if (await agree.isVisible().catch(() => false)) await agree.click();
    const city = page.getByRole('radiogroup', { name: 'شهر' }).getByRole('radio').first();
    if (await city.isVisible().catch(() => false)) await city.click();
    const next = page
      .getByRole('button', {
        name: /^(رد کردن|می‌پذیرم و ادامه|اجازه می‌دهم|تأیید و ادامه|ادامه|شروع شیفت|بعداً|فعلاً نه)/,
      })
      .first();
    if (!(await next.isVisible().catch(() => false)) || !(await next.isEnabled())) return;
    await next.click();
    await page.waitForTimeout(900);
  }
}
async function tabs(page, shot) {
  const names = await page.getByRole('navigation').last().getByRole('button').allInnerTexts();
  for (const [i, name] of names.entries()) {
    await page.getByRole('navigation').last().getByRole('button').nth(i).click();
    await page.waitForTimeout(1500);
    await shot(`tab-${i}`, name.trim());
  }
}
/** The address page: the real map opens, a tap picks the point (needs the web map keys in the environment). */
async function addressMap(page, shot) {
  await page.getByText('آدرس‌های من').last().click();
  await page
    .getByRole('button', { name: /افزودن آدرس|آدرس جدید/ })
    .last()
    .click();
  const canvas = page.locator('canvas');
  await canvas.waitFor({ timeout: 15000 });
  await page.getByText('در حال بارگذاری نقشه…').waitFor({ state: 'hidden', timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot('address-map');
  const box = await canvas.boundingBox();
  await page.mouse.click(box.x + 150, box.y + 180);
  await page.waitForTimeout(1500);
  await shot('address-picked');
}
const APPS = {
  customer: { port: 5173, phone: `0911000000${N}` },
  panel: { port: 5175, phone: `0912000000${N}` },
  courier: { port: 5177, phone: `0913000000${N}` },
  site: { port: 5179, phone: `0911000001${N}`, path: '/login?after=%2Forders' },
};

// The map needs WebGL, which headless Chromium has only through its software renderer.
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, app] of Object.entries(APPS)) {
  if (which !== 'all' && which !== name) continue;
  console.log(`\n# ${name}`);
  const page = await (
    await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'fa-IR',
      permissions: ['geolocation', 'notifications'],
      geolocation: { latitude: 35.7, longitude: 51.4 },
    })
  ).newPage();
  page.on('response', async (r) => {
    if (r.url().includes('/api/v1') && r.status() >= 400)
      console.log(
        `  ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname} ${(await r.text().catch(() => '')).slice(0, 220)}`,
      );
  });
  page.on('pageerror', (e) => console.log(`  SCRIPT ERROR ${e.message.slice(0, 300)}`));
  const shot = async (id, label = id) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}-${id}.png` });
    console.log(`  [${label}] ${await text(page)}`);
  };
  try {
    // localhost: the web map keys do not accept 127.0.0.1.
    await page.goto(`http://localhost:${app.port}${app.path ?? '/'}`, { waitUntil: 'load' });
    await page.waitForTimeout(4000);
    const cookies = page.getByRole('button', { name: 'فقط ضروری' }).first();
    if (await cookies.isVisible().catch(() => false)) await cookies.click();
    await shot('start');
    if (name === 'customer') {
      await firstRun(page);
      await page.getByRole('navigation').last().getByRole('button').last().click();
      await page.getByRole('button', { name: 'ورود یا ثبت‌نام' }).first().click();
      await page.waitForTimeout(1000);
    }
    await login(page, app.phone);
    await firstRun(page);
    await page.waitForTimeout(1500);
    await shot('signed-in');
    if (name !== 'site') await tabs(page, shot);
    if (name === 'customer') await addressMap(page, shot);
  } catch (e) {
    console.log(`  STOPPED ${String(e.message).split('\n')[0]}`);
    await shot('stopped');
  }
  await page.context().close();
}
await browser.close();
