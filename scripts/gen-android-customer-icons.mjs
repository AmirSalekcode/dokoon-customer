// Customer Android app launcher icons + native launch screen (owner request 2026-11-28), rendered with headless
// Chromium (Playwright). Same look as the customer PWA icon (scripts/gen-icons.mjs): the Dokoon tile from
// assets/logo/Asset_13.svg — white «D» and orange mark on the navy tile. Replaces Capacitor's default icon.
// Writes into 'android/app/src/main/res'.
// Usage: node scripts/gen-android-customer-icons.mjs
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const res = path.join(root, 'android/app/src/main/res');
const tileSvg = await readFile(path.join(root, 'assets/logo/Asset_13.svg'), 'utf8');
// The same logo without its navy tile: white «D» + orange mark only (adaptive foreground, round icon).
const markSvg = tileSvg.replace(/<rect class="cls-3"[^>]*\/>/, '');
if (markSvg === tileSvg) throw new Error('Asset_13.svg: tile <rect class="cls-3"> not found');

// Raster brand assets, not UI: literal colors mirror the logo (navy tile) and the --bg tokens (light / dark).
const NAVY = '#172B50';
const NAVY_DARK = '#0F1B35';
const BG_LIGHT = '#FBF0E6';
const BG_DARK = '#17120F';

/** `svg` file sized to s×s, placed at (x, y). */
const place = (svg, x, y, s) =>
  svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${s}" height="${s}" `).replace(/<\?xml[^>]*\?>/, '');

/**
 * w×h canvas. kind: 'tile' (logo tile fills `f` of the shorter side, on `bg` or transparent),
 * 'round' (navy circle + mark), 'mark' (mark only, transparent).
 */
function canvas(w, h, kind, f, bg) {
  const s = Math.min(w, h) * f;
  const x = (w - s) / 2;
  const y = (h - s) / 2;
  const grad =
    `<defs><linearGradient id="bgN" x1="0" y1="1" x2="0" y2="0">` +
    `<stop offset="0" stop-color="${NAVY}"/><stop offset="1" stop-color="${NAVY_DARK}"/></linearGradient></defs>`;
  let body = '';
  if (kind === 'tile')
    body = (bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : '') + place(tileSvg, x, y, s);
  if (kind === 'round') {
    const r = Math.min(w, h) / 2;
    body = `${grad}<circle cx="${w / 2}" cy="${h / 2}" r="${r}" fill="url(#bgN)"/>` + place(markSvg, x, y, s);
  }
  if (kind === 'mark') body = place(markSvg, x, y, s);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ` +
    `style="display:block">${body}</svg>`
  );
}

const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
for (const [d, k] of Object.entries(DENSITY)) {
  const launcher = Math.round(48 * k);
  // Legacy square icon = the rounded logo tile, like the PWA icon.
  jobs.push([`mipmap-${d}/ic_launcher.png`, launcher, launcher, canvas(launcher, launcher, 'tile', 1)]);
  jobs.push([
    `mipmap-${d}/ic_launcher_round.png`,
    launcher,
    launcher,
    canvas(launcher, launcher, 'round', 1),
  ]);
  // Adaptive foreground: 108dp canvas. The «D» is ≈73% of the logo's box and almost square, so its corners
  // must stay inside the 66dp safe circle (circle launchers clip there): 0.62 × 108 × 0.73 ≈ 49dp wide.
  const fg = Math.round(108 * k);
  jobs.push([`mipmap-${d}/ic_launcher_foreground.png`, fg, fg, canvas(fg, fg, 'mark', 0.62)]);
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
for (const [d, [w, h]] of Object.entries(SPLASH)) {
  // Native launch screen: the logo tile on the app background, light, plus a night variant for dark phones.
  const night = d === 'drawable' ? 'drawable-night' : d.replace(/-(m|h|xh|xxh|xxxh)dpi$/, '-night-$1dpi');
  jobs.push([`${d}/splash.png`, w, h, canvas(w, h, 'tile', 0.28, BG_LIGHT)]);
  jobs.push([`${night}/splash.png`, w, h, canvas(w, h, 'tile', 0.28, BG_DARK)]);
}

const browser = await chromium.launch({ args: ['--disable-gpu'] });
const page = await browser.newPage();
for (const [file, w, h, body] of jobs) {
  await mkdir(path.dirname(path.join(res, file)), { recursive: true });
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${body}</body></html>`);
  await page.screenshot({ path: path.join(res, file), omitBackground: true });
  console.log('wrote', file);
}
await browser.close();
await writeFile(
  path.join(res, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${NAVY}</color>\n</resources>\n`,
);
console.log('wrote values/ic_launcher_background.xml');
