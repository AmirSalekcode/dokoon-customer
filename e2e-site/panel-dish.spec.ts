import { expect, test, type Page } from '@playwright/test';

// KAN-164 (S9.2): the dish editor as a website page — deep link, photo review, discount, option groups.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function signIn(page: Page, after: string) {
  await page.goto(`/login?after=${encodeURIComponent(after)}`);
  await page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
  await page.getByLabel('شماره‌ی موبایل').fill('09130000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
  await page.getByLabel('کد تأیید').fill('1234');
  await expect(page).toHaveURL(new RegExp(`${after}$`));
}

const editor = (page: Page) => page.locator('[data-screen="dish"]:not([hidden])');

test('a dish opens by its own URL and back returns to the menu page', async ({ page }) => {
  await signIn(page, '/panel/menu');
  await page.getByRole('button', { name: 'ویرایش جوجه‌کباب با استخوان' }).click();
  await expect(page).toHaveURL(/\/panel\/menu\/m2$/);
  await expect(page.getByRole('heading', { name: 'ویرایش غذا', level: 2 })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/panel\/menu$/);
  await page.goto('/panel/menu/m2');
  await expect(editor(page).getByLabel('نام غذا')).toHaveValue('جوجه‌کباب با استخوان');
});

test('a photo waits for Dokoon review; a large or non-image file is refused before upload', async ({
  page,
}) => {
  await signIn(page, '/panel/menu/m2');
  let uploads = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/uploads')) uploads += 1;
  });
  const input = editor(page).getByTestId('dish-photo-file');
  await input.setInputFiles({
    name: 'menu.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(page.getByText(/این نوع فایل پذیرفته نمی‌شود/)).toBeVisible();
  await input.setInputFiles({
    name: 'big.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.alloc(6 * 1024 * 1024, 1),
  });
  await expect(page.getByText(/حجم/).first()).toBeVisible();
  expect(uploads).toBe(0);
  await expect(editor(page).getByRole('button', { name: /بارگذاری عکس واقعی/ })).toBeVisible();
});

test('a festival discount saves and the menu shows the badge', async ({ page }) => {
  await signIn(page, '/panel/menu/m2');
  await editor(page).getByRole('switch', { name: 'تخفیف روی این غذا' }).click();
  await editor(page).getByRole('button', { name: '۱۰٪' }).click();
  await editor(page).getByRole('button', { name: 'جشنواره' }).click();
  await editor(page).getByRole('button', { name: '۳ روز' }).click();
  await page.getByRole('button', { name: 'ذخیره‌ی غذا' }).click();
  await expect(page).toHaveURL(/\/panel\/menu$/);
  const row = page.getByRole('button', { name: 'ویرایش جوجه‌کباب با استخوان' }).locator('xpath=ancestor::li');
  await expect(row.getByText('جشنواره ۱۰٪')).toBeVisible();
});

test('a discounted price above the price is refused inline', async ({ page }) => {
  await signIn(page, '/panel/menu/m2');
  await editor(page).getByRole('switch', { name: 'تخفیف روی این غذا' }).click();
  await editor(page).getByLabel('قیمت با تخفیف').fill('300000');
  await expect(page.getByText('قیمت با تخفیف باید کمتر از قیمت اصلی باشد')).toBeVisible();
});

test('an option group keeps its pick limit within 1..8 and saves with the dish', async ({ page }) => {
  await signIn(page, '/panel/menu/m1');
  const card = editor(page).getByRole('region', { name: 'گروه نوشیدنی' });
  await card.getByRole('button', { name: 'افزودن گزینه به نوشیدنی' }).click();
  await expect(page.getByRole('heading', { name: 'ویرایش گروه گزینه' })).toBeVisible();
  const down = page.getByRole('button', { name: 'کاهش حداکثر تعداد انتخاب' });
  await expect(down).toBeDisabled();
  await page.getByLabel('نام گزینه‌ی ۳').fill('آب معدنی');
  await page.getByRole('button', { name: 'افزایش حداکثر تعداد انتخاب' }).click();
  await page.getByRole('button', { name: 'ذخیره‌ی گروه' }).click();
  await expect(
    editor(page).getByRole('region', { name: 'گروه نوشیدنی' }).getByText('تا ۲ مورد · اختیاری'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'ذخیره‌ی غذا' }).click();
  await expect(page).toHaveURL(/\/panel\/menu$/);
});
