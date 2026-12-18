// k6 speed test for «ticket»: support → «تیکت‌های من» → first ticket (logged in).
import { browser } from 'k6/browser';
import { goToMenuItem, navigate, openWithCart, pageOptions } from '../lib/page.js';

export const options = pageOptions();

export default async function () {
  const { context, page } = await openWithCart(browser);
  try {
    await goToMenuItem(page, 'پشتیبانی و پرسش‌های متداول', 'support');
    await navigate(
      page,
      '(//main[@data-screen="support"]//ul[@aria-label="تیکت‌های من"]//button)[1]',
      'ticket',
      'ol[aria-label="پیام‌ها"]',
    );
  } finally {
    await page.close();
    await context.close();
  }
}
