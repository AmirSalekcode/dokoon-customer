// Cuts the network under each app of the LOCAL front (compose.front.yml), moves around, brings it back, and
// measures a first visit on a slow phone network:  node scripts/backend/offline-check.mjs [app…]
import { chromium } from '@playwright/test';

const N = process.env.BACKEND_ACCOUNT ?? '1';
const APPS = {
  customer: { port: 5173, phone: `0911000000${N}`, account: true },
  panel: { port: 5175, phone: `0912000000${N}` },
  courier: { port: 5177, phone: `0913000000${N}` },
  site: { port: 5179, links: true },
};
const text = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 260));

async function login(p, phone) {
  await p.getByLabel(/شماره/).first().fill(phone);
  const terms = p.getByRole('checkbox').first();
  if (await terms.count()) await terms.click();
  await p
    .getByRole('button', { name: /دریافت کد|ارسال کد/ })
    .first()
    .click();
  await p.getByLabel(/کد/).first().waitFor();
  await p.waitForTimeout(800);
  await p.keyboard.type(process.env.BACKEND_OTP ?? '1234', { delay: 40 });
  await p.waitForTimeout(2500);
  await firstRun(p);
}
/** First-run pages: intro, city, terms, device permissions, shift start. */
async function firstRun(p) {
  const cookies = p.getByRole('button', { name: 'فقط ضروری' }).first();
  if (await cookies.isVisible().catch(() => false)) await cookies.click();
  for (let i = 0; i < 8; i++) {
    const city = p.getByRole('radiogroup', { name: 'شهر' }).getByRole('radio').first();
    if (await city.isVisible().catch(() => false)) await city.click();
    const next = p
      .getByRole('button', {
        name: /^(رد کردن|می‌پذیرم و ادامه|اجازه می‌دهم|تأیید و ادامه|ادامه|شروع شیفت|بعداً|فعلاً نه)/,
      })
      .first();
    if (!(await next.isVisible().catch(() => false)) || !(await next.isEnabled())) return;
    await next.click();
    await p.waitForTimeout(900);
  }
}
async function run(app) {
  const { port, phone, account, links } = APPS[app];
  const url = `http://localhost:${port}/`;
  const log = (step, value) => console.log(`${app} | ${step} | ${value}`);
  const ctx = await browser.newContext({
    locale: 'fa-IR',
    permissions: ['geolocation', 'notifications'],
    viewport: { width: 390, height: 844 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => log('SCRIPT ERROR', e.message));
  await p.goto(url);
  await p.waitForTimeout(2500);
  await firstRun(p);
  if (account) {
    await p.getByRole('navigation').last().getByRole('button').last().click();
    await p.getByRole('button', { name: 'ورود یا ثبت‌نام' }).first().click();
  }
  if (phone) await login(p, phone);
  log('online', await text(p));
  const tabs = p.getByRole('navigation').last().getByRole('button');
  const go = async (i) =>
    links
      ? p.evaluate((h) => document.querySelector(`a[href="${h}"]`)?.click(), i ? '/restaurants' : '/')
      : tabs
          .nth(i)
          .click({ timeout: 4000 })
          .catch(() => log(`tab ${i}`, 'covered'));
  await ctx.setOffline(true);
  await p.waitForTimeout(1500);
  log('offline', await text(p));
  await go(1);
  await p.waitForTimeout(3500);
  log('offline, other page', await text(p));
  await ctx.setOffline(false);
  await p.waitForTimeout(6000);
  log('back online, untouched', await text(p));
  const again = p.getByRole('button', { name: /تلاش/ }).first();
  if (await again.isVisible().catch(() => false)) {
    await again.click();
    await p.waitForTimeout(2500);
    log('after retry', await text(p));
  }
  await ctx.close();
}
/** First visit at ~1.6 Mbit/s with 150 ms delay and a 4× slower processor. */
async function slow(app) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 200_000,
    uploadThroughput: 93_000,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t = Date.now();
  await p.goto(`http://localhost:${APPS[app].port}/`, { waitUntil: 'commit' });
  await p.waitForFunction(() => document.querySelectorAll('button, a').length > 1, null, { timeout: 30_000 });
  console.log(`${app} | slow first visit | usable after ${((Date.now() - t) / 1000).toFixed(1)} s`);
  await ctx.close();
}
const browser = await chromium.launch();
const list = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(APPS);
await Promise.all(
  list.map((a) => run(a).catch((e) => console.log(`${a} | FAILED | ${e.message.split('\n')[0]}`))),
);
for (const a of list)
  await slow(a).catch((e) => console.log(`${a} | slow FAILED | ${e.message.split('\n')[0]}`));
await browser.close();
