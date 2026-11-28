// Restaurant app icon artwork (owner request 2026-11-28): one of the Dokoon family, clearly the app for the
// restaurant owner — the Dokoon mark wears a white chef's hat, on the dark business-header tile (--hd, D-109),
// so the three apps differ at a glance: customer navy, courier orange scooter, restaurant dark + chef hat.
// Shared by scripts/gen-icons.mjs (PWA) and scripts/gen-android-panel-icons.mjs (APK).
// Raster brand assets, not UI: literal colors mirror the tokens (--hd, restaurant logo colors, brand orange).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sprite = readFileSync(path.join(root, 'src/assets/art-sprite.svg'), 'utf8');
const MARK = sprite.match(/<symbol id="dk-mark"[^>]*>([\s\S]*?)<\/symbol>/)[1];
const ORANGE = sprite.match(/<linearGradient id="gO"[\s\S]*?<\/linearGradient>/)[0];

export const COLORS = {
  hd: '#1F1A17',
  hdTop: '#3B312B',
  logo1: '#F6EEE8',
  logo2: '#E7DCD2',
  hat: '#FFFFFF',
  hatShade: '#E9E1DA',
  pleat: '#D3C6BA',
  brand: '#E4501E',
};
const C = COLORS;

const DEFS =
  '<linearGradient id="riBg" x1="0.3" y1="0" x2="0.7" y2="1">' +
  `<stop offset="0" stop-color="${C.hdTop}"/><stop offset="1" stop-color="${C.hd}"/></linearGradient>` +
  '<linearGradient id="riHat" x1="0" y1="0" x2="0" y2="1">' +
  `<stop offset="0" stop-color="${C.hat}"/><stop offset="1" stop-color="${C.hatShade}"/></linearGradient>` +
  // The mark's own gradients: light body (the panel header logo) + the brand orange accent.
  '<linearGradient id="gN" x1="126.54" y1="251.16" x2="126.54" y2="0" gradientUnits="userSpaceOnUse">' +
  `<stop offset=".01" stop-color="${C.logo1}"/><stop offset="1" stop-color="${C.logo2}"/></linearGradient>` +
  ORANGE;

/** Chef's hat (toque): three puffs, pleats, an orange-striped band; tilted, sitting on the mark. 200×200 grid. */
const HAT =
  // Slightly enlarged around its band so it still reads at 48 px.
  '<g id="chef-hat" transform="translate(116 72) rotate(-12) scale(1.14) translate(-116 -70)">' +
  '<g fill="url(#riHat)">' +
  '<circle cx="95" cy="40" r="17"/><circle cx="137" cy="40" r="17"/><circle cx="116" cy="30" r="22"/>' +
  '<rect x="91" y="38" width="50" height="22"/></g>' +
  `<g stroke="${C.pleat}" stroke-width="2.6" stroke-linecap="round" fill="none">` +
  '<path d="M105 44 V58"/><path d="M116 38 V58"/><path d="M127 44 V58"/></g>' +
  `<rect x="88" y="57" width="56" height="13" rx="3.5" fill="${C.hat}"/>` +
  `<rect x="88" y="61.5" width="56" height="3.5" fill="${C.brand}"/>` +
  '</g>';

/** The artwork on a 200×200 grid (inside the adaptive-icon safe circle at scale 1). */
const ART =
  '<g transform="translate(0 6)">' +
  // The Dokoon mark, large, wearing the hat on its top.
  `<svg x="40" y="66" width="120" height="119" viewBox="0 0 253.08 251.16">${MARK}</svg>` +
  HAT +
  '</g>';

/**
 * w×h canvas; the 200-grid artwork fills `scale` of the shorter side.
 * `shape`: square | rounded | circle | none (transparent background, for the adaptive foreground).
 */
export function restaurantIconSvg(w, h, scale, shape) {
  const m = Math.min(w, h) * scale;
  const bg =
    shape === 'none'
      ? ''
      : shape === 'circle'
        ? `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2}" fill="url(#riBg)"/>`
        : `<rect width="${w}" height="${h}" rx="${shape === 'rounded' ? Math.min(w, h) * 0.22 : 0}" fill="url(#riBg)"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">` +
    `<defs>${DEFS}</defs>${bg}` +
    `<svg x="${(w - m) / 2}" y="${(h - m) / 2}" width="${m}" height="${m}" viewBox="0 0 200 200">${ART}</svg></svg>`
  );
}
