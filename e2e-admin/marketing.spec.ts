import { deflateSync, crc32 } from 'node:zlib';
import { expect, test } from '@playwright/test';

// KAN-232: the admin creates a banner (3:1 image, day range, destination from a list) and switches one off.
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'dk_mock_admin', value: 'a1', url: 'http://127.0.0.1' }]);
});

/** A real 1200×400 grey PNG (3:1) made on the fly, so the browser decodes it for the ratio check. */
function png(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width, 200)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test('banners: create one with an image, a day range and a destination; switch one off', async ({ page }) => {
  await page.goto('/banners');
  await page.getByRole('button', { name: 'بنر جدید' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'banner.png',
    mimeType: 'image/png',
    buffer: png(1200, 400),
  });
  await dialog.getByLabel(/عنوان/).fill('بنر آزمایشی');
  const end = dialog.getByRole('group', { name: 'روز پایان نمایش' });
  await end.locator('button:not([disabled]):not([aria-label*="ماه"])').last().click();
  await dialog.getByRole('button', { name: 'ساخت بنر' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'بنرها' }).getByText('بنر آزمایشی')).toBeVisible();

  await page.getByRole('button', { name: 'غیرفعال کردن تخفیف شب یلدا' }).click();
  await expect(page.getByRole('button', { name: 'فعال کردن تخفیف شب یلدا' })).toBeVisible();
});
