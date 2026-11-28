// Courier Android app launcher icons + splash (KAN-103), rendered with headless Chromium (Playwright).
// Same artwork as the courier PWA icon (scripts/courier-icon.mjs, owner request 2026-11-28): the Dokoon mark
// as the delivery box on a white scooter, on the orange courier-header gradient. Writes into
// android-courier/android/app/src/main/res.
// Usage: node scripts/gen-android-courier-icons.mjs
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { COLORS, courierIconSvg } from './courier-icon.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const res = path.join(root, 'android-courier/android/app/src/main/res');
// Raster brand assets, not UI: the artwork and its literal colors live in scripts/courier-icon.mjs.
const HD_TO = COLORS.hdTo;
const svg = courierIconSvg;

const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
for (const [d, k] of Object.entries(DENSITY)) {
  const launcher = Math.round(48 * k);
  jobs.push([`mipmap-${d}/ic_launcher.png`, launcher, launcher, svg(launcher, launcher, 0.92, 'rounded')]);
  jobs.push([
    `mipmap-${d}/ic_launcher_round.png`,
    launcher,
    launcher,
    svg(launcher, launcher, 0.84, 'circle'),
  ]);
  // Adaptive foreground: 108dp canvas, keep the artwork inside the 66dp safe zone.
  const fg = Math.round(108 * k);
  jobs.push([`mipmap-${d}/ic_launcher_foreground.png`, fg, fg, svg(fg, fg, 0.6, 'none')]);
}
const SPLASH = {
  drawable: [480, 320],
  'drawable-land-mdpi': [480, 320],
  'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960],
  'drawable-land-xxxhdpi': [1920, 1280],
  'drawable-port-mdpi': [320, 480],
  'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600],
  'drawable-port-xxxhdpi': [1280, 1920],
};
for (const [d, [w, h]] of Object.entries(SPLASH))
  jobs.push([`${d}/splash.png`, w, h, svg(w, h, 0.42, 'square')]);

const browser = await chromium.launch({ args: ['--disable-gpu'] });
const page = await browser.newPage();
for (const [file, w, h, body] of jobs) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${body}</body></html>`);
  await page.screenshot({ path: path.join(res, file), omitBackground: true });
  console.log('wrote', file);
}
await browser.close();
await writeFile(
  path.join(res, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${HD_TO}</color>\n</resources>\n`,
);
