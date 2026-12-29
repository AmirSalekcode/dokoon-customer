// Opens every admin page against a LOCAL backend and reports refused calls and script errors.
//   BACKEND_ADMIN_PHONE=… BACKEND_ADMIN_PASSWORD=… BACKEND_ADMIN_CODE=… node scripts/backend/admin-check.mjs [folder]
import { chromium } from '@playwright/test';

const {
  BACKEND_ADMIN_PHONE: phone,
  BACKEND_ADMIN_PASSWORD: password,
  BACKEND_ADMIN_CODE: code,
} = process.env;
const shots = process.argv[2];
const browser = await chromium.launch();
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'fa-IR' })
).newPage();
let where = 'login';
page.on('response', async (r) => {
  if (r.url().includes('/api/v1') && r.status() >= 400)
    console.log(
      `  (${where}) ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname} ${(await r.text().catch(() => '')).slice(0, 260)}`,
    );
});
page.on('pageerror', (e) => console.log(`  (${where}) SCRIPT ERROR ${e.message.slice(0, 300)}`));
const text = () =>
  page.evaluate(() =>
    (document.querySelector('main') ?? document.body).innerText.replace(/\s+/g, ' ').slice(0, 260),
  );
try {
  await page.goto('http://127.0.0.1:5181/', { waitUntil: 'load' });
  page.setDefaultTimeout(8000);
  await page.getByLabel('موبایل یا ایمیل').fill(phone);
  await page.keyboard.press('Enter');
  await page.getByLabel('رمز عبور', { exact: true }).fill(password);
  await page.keyboard.press('Enter');
  await page.getByLabel(/کد پیامک/).fill(code, { timeout: 8000 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  const nav = page.getByRole('navigation').first();
  const links = nav.locator('a,button');
  const n = await links.count();
  console.log(`  signed in, ${n} menu items: ${await text()}`);
  for (let i = 0; i < n; i++) {
    where = (await links.nth(i).innerText()).trim().replace(/\s+/g, ' ');
    if (!(await links.nth(i).isEnabled())) continue;
    await links.nth(i).click({ timeout: 3000 });
    await page.waitForTimeout(1100);
    if (shots) await page.screenshot({ path: `${shots}/admin-${i}.png` });
    console.log(`  [${where}] ${await text()}`);
  }
  // A fresh database has no partner terms; registration and the rescue courier need them.
  if (process.env.BACKEND_PUBLISH_TERMS) {
    where = 'partner terms';
    await page.goto('http://127.0.0.1:5181/content');
    await page.getByLabel('متن', { exact: true }).fill('متن آزمایشی قوانین همکاری (فقط سرور محلی)');
    await page.getByRole('button', { name: 'انتشار نسخه‌ی تازه' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/دلیل/).fill('آزمایش روی سرور محلی');
    await dialog.getByLabel(/رمز عبور/).fill(password);
    await dialog.getByRole('button', { name: 'انتشار', exact: true }).click();
    await page.waitForTimeout(2000);
    console.log(
      `  [partner terms] ${(await page.getByRole('dialog').count()) ? await page.getByRole('dialog').innerText() : await text()}`,
    );
    if (shots) await page.screenshot({ path: `${shots}/admin-terms.png` });
  }
} catch (e) {
  console.log(`  STOPPED (${where}) ${String(e.message).split('\n')[0]} :: ${await text()}`);
}
await browser.close();
