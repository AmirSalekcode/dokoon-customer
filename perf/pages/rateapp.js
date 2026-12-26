// k6 speed test for «rateapp»: returning guest → hamburger menu → «rate the app».
import { browser } from 'k6/browser';
import { openApp, goToMenuItem, pageOptions } from '../lib/page.js';

const brand = JSON.parse(open('../../brand/brand.json'));

export const options = pageOptions();

export default async function () {
  const { context, page } = await openApp(browser);
  try {
    await goToMenuItem(page, `امتیاز دادن به ${brand.name}`, 'rateapp', '[role="radiogroup"]');
  } finally {
    await page.close();
    await context.close();
  }
}
