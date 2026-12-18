// k6 speed test for «newticket»: hamburger menu → «پشتیبانی و پرسش‌های متداول» → «ثبت تیکت جدید» (logged in).
import { browser } from 'k6/browser';
import { goToMenuItem, navigate, openWithCart, pageOptions } from '../lib/page.js';

export const options = pageOptions();

export default async function () {
  const { context, page } = await openWithCart(browser);
  try {
    await goToMenuItem(page, 'پشتیبانی و پرسش‌های متداول', 'support');
    await navigate(
      page,
      '//main[@data-screen="support"]//button[normalize-space(.)="ثبت تیکت جدید"]',
      'newticket',
      '[role="radiogroup"]',
    );
  } finally {
    await page.close();
    await context.close();
  }
}
