// Fleet manager in the courier app, then the new driver's own sign-in, against a LOCAL backend:
//   node scripts/backend/fleet-check.mjs [screenshot folder]
import { chromium } from '@playwright/test';

const shots = process.argv[2];
const CODE = process.env.BACKEND_OTP ?? '1234';
const driver = `0915${String(Date.now()).slice(-7)}`;
const browser = await chromium.launch();
const open = async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'fa-IR',
    permissions: ['geolocation', 'notifications'],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('response', async (r) => {
    if (r.url().includes('/api/v1') && r.status() >= 400)
      console.log(
        `  ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname} ${(await r.text().catch(() => '')).slice(0, 200)}`,
      );
  });
  await page.goto('http://127.0.0.1:5177/');
  await page.getByRole('button', { name: 'مدیر ناوگان هستم' }).waitFor();
  await page.getByRole('button', { name: 'فقط ضروری' }).click();
  return page;
};
const signIn = async (page, phone) => {
  await page.getByLabel('شماره‌ی موبایل').last().fill(phone);
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).last().click();
  await page.getByLabel(/رقمی/).fill(CODE);
};
const show = async (page, name) => {
  await page.waitForTimeout(1500);
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
  console.log(
    `  [${name}] ${await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400))}`,
  );
};
let failed = false;
try {
  const manager = await open();
  await manager.getByRole('button', { name: 'مدیر ناوگان هستم' }).click();
  await signIn(manager, '09140000001');
  await manager.getByLabel('نام پیک').fill('پیک آزمایشی');
  await manager.getByLabel('شماره‌ی موبایل پیک').fill(driver);
  await manager.getByRole('button', { name: 'افزودن' }).click();
  await show(manager, 'fleet-added');
  await manager.reload();
  await manager.getByRole('heading', { level: 1 }).first().waitFor();
  await show(manager, 'fleet-reloaded');
  const own = await open();
  await signIn(own, driver);
  await show(own, 'fleet-driver');
  await manager.getByRole('switch').first().click();
  await show(manager, 'fleet-off');
} catch (e) {
  failed = true;
  console.log(`  STOPPED ${String(e.message).split('\n')[0]}`);
}
await browser.close();
process.exit(failed ? 1 : 0);
