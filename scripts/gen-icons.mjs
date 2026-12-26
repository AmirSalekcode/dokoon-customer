// Renders PWA icons with headless Chromium (Playwright).
//   public/icons        customer app: brand/logo/app-icon.svg (also copied to site/admin)
//   public-panel/icons  restaurant panel (D-146, replaces D-109): the light Dokoon mark wearing a white chef hat
//                       on the dark business-header tile (--hd) — scripts/restaurant-icon.mjs, shared with the
//                       Android launcher icons; clearly the restaurant owner's app next to customer and courier.
//   public-courier/icons courier app (KAN-85): the same mark, white with a dark accent, on the orange
//                       courier-header gradient (--hd-from → --hd-to) — a third, clearly different icon.
// Normally run by `npm run brand:apply`, after a change in the brand folder.
// Usage: node scripts/gen-icons.mjs [customer|panel|courier …]   (no argument = all apps)
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { courierIconSvg } from './courier-icon.mjs';
import { restaurantIconSvg } from './restaurant-icon.mjs';
import { brand, readLogo, root } from './brand/source.mjs';

const APP_ICON = readLogo('app-icon.svg');
const customerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${APP_ICON.viewBox}">${APP_ICON.inner}</svg>\n`;
// Icons are raster/brand assets, not UI: literal colors mirror the tokens
// the brand's appIcon colours. Panel and courier colors live in scripts/restaurant-icon.mjs and scripts/courier-icon.mjs.
const NAVY = brand.appIcon.background;

/** Panel icon (D-146): the chef-hat artwork on the dark tile; `scale` = share of the tile the artwork fills. */
function panelSvg({ scale, rounded }) {
  return (
    restaurantIconSvg(128, 128, scale, rounded ? 'rounded' : 'square')
      .replace(' width="128" height="128"', '')
      .replace(' style="display:block"', '') + '\n'
  );
}

/**
 * Courier icon (owner request 2026-11-28): the Dokoon mark as the delivery box on a white scooter, on the
 * orange gradient tile — scripts/courier-icon.mjs, shared with the Android launcher icons.
 */
function courierSvg({ scale, rounded }) {
  return (
    courierIconSvg(128, 128, scale, rounded ? 'rounded' : 'square')
      .replace(' width="128" height="128"', '')
      .replace(' style="display:block"', '') + '\n'
  );
}

const customer = {
  out: 'public/icons',
  svg: customerSvg,
  targets: [
    { file: 'icon-192.png', size: 192, pad: 0, bg: 'transparent' },
    { file: 'icon-512.png', size: 512, pad: 0, bg: 'transparent' },
    // Maskable icons need a safe zone: the mark is drawn at 80% on the brand's dark logo color.
    { file: 'icon-maskable-512.png', size: 512, pad: 0.1, bg: NAVY },
    { file: 'apple-touch-icon.png', size: 180, pad: 0, bg: NAVY },
  ],
};
const panel = {
  out: 'public-panel/icons',
  svg: panelSvg({ scale: 0.92, rounded: true }),
  targets: [
    { file: 'icon-192.png', size: 192, svg: panelSvg({ scale: 0.92, rounded: true }) },
    { file: 'icon-512.png', size: 512, svg: panelSvg({ scale: 0.92, rounded: true }) },
    // Maskable: full-bleed square, artwork inside the 80% safe circle; iOS rounds the corners itself.
    { file: 'icon-maskable-512.png', size: 512, svg: panelSvg({ scale: 0.72, rounded: false }) },
    { file: 'apple-touch-icon.png', size: 180, svg: panelSvg({ scale: 0.9, rounded: false }) },
  ],
};

const courier = {
  out: 'public-courier/icons',
  svg: courierSvg({ scale: 0.92, rounded: true }),
  targets: [
    { file: 'icon-192.png', size: 192, svg: courierSvg({ scale: 0.92, rounded: true }) },
    { file: 'icon-512.png', size: 512, svg: courierSvg({ scale: 0.92, rounded: true }) },
    // Maskable: keep the artwork inside the 80% safe circle.
    { file: 'icon-maskable-512.png', size: 512, svg: courierSvg({ scale: 0.72, rounded: false }) },
    { file: 'apple-touch-icon.png', size: 180, svg: courierSvg({ scale: 0.9, rounded: false }) },
  ],
};

const wanted = new Set(process.argv.slice(2));
const want = (app) => wanted.size === 0 || wanted.has(app);

const browser = await chromium.launch({ args: ['--disable-gpu'] });
const page = await browser.newPage();

async function render(file, size, html, transparent) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html);
  await page.screenshot({ path: file, omitBackground: transparent });
}

/** Panel / courier: one SVG per target, drawn edge to edge (the tile is part of the SVG). */
async function renderTiles(app) {
  await mkdir(path.join(root, app.out), { recursive: true });
  await writeFile(path.join(root, app.out, 'icon.svg'), app.svg);
  for (const t of app.targets) {
    await render(
      path.join(root, app.out, t.file),
      t.size,
      `<html><body style="margin:0;width:${t.size}px;height:${t.size}px">${t.svg.replace('<svg ', `<svg width="${t.size}" height="${t.size}" style="display:block" `)}</body></html>`,
      true,
    );
    console.log('wrote', path.join(app.out, t.file));
  }
}

if (want('customer')) {
  await mkdir(path.join(root, customer.out), { recursive: true });
  await writeFile(path.join(root, customer.out, 'icon.svg'), customer.svg);
  for (const t of customer.targets) {
    const inner = Math.round(t.size * (1 - t.pad * 2));
    await render(
      path.join(root, customer.out, t.file),
      t.size,
      `<html><body style="margin:0;background:${t.bg};display:grid;place-items:center;width:${t.size}px;height:${t.size}px">` +
        `<div style="width:${inner}px;height:${inner}px">${customerSvg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
      t.bg === 'transparent',
    );
    console.log('wrote', path.join(customer.out, t.file));
  }
}
if (want('panel')) await renderTiles(panel);
if (want('courier')) await renderTiles(courier);
await browser.close();
