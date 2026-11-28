// Courier app icon artwork (owner request 2026-11-28): one of the Dokoon family, clearly for motorbike
// couriers — the Dokoon mark *is the delivery box* on a white scooter riding right → left, on the courier
// orange gradient. Shared by scripts/gen-icons.mjs (PWA) and scripts/gen-android-courier-icons.mjs (APK).
// Raster brand assets, not UI: literal colors mirror the tokens (--hd-from, --hd-to, --sc-*).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sprite = readFileSync(path.join(root, 'src/assets/art-sprite.svg'), 'utf8');
const MARK = sprite.match(/<symbol id="dk-mark"[^>]*>([\s\S]*?)<\/symbol>/)[1];

export const COLORS = {
  hdFrom: '#C2410C',
  hdTo: '#E4501E',
  white: '#FFFFFF',
  shade: '#FFE1D2',
  ink: '#1F1A17',
  rim: '#E9E4DF',
};
const C = COLORS;

const DEFS =
  '<linearGradient id="ciBg" x1="0.33" y1="0" x2="0.67" y2="1">' +
  `<stop offset="0" stop-color="${C.hdFrom}"/><stop offset="1" stop-color="${C.hdTo}"/></linearGradient>` +
  '<linearGradient id="ciBody" x1="0" y1="0" x2="0" y2="1">' +
  `<stop offset="0" stop-color="${C.white}"/><stop offset="1" stop-color="${C.shade}"/></linearGradient>` +
  // The mark's own gradients (white mark with a dark accent, as in the existing courier icon).
  '<linearGradient id="gN" x1="126.54" y1="251.16" x2="126.54" y2="0" gradientUnits="userSpaceOnUse">' +
  `<stop offset=".01" stop-color="${C.white}"/><stop offset="1" stop-color="#FFF3EA"/></linearGradient>` +
  `<linearGradient id="gO"><stop offset="0" stop-color="${C.ink}"/></linearGradient>`;

const wheel = (cx) =>
  `<circle cx="${cx}" cy="146" r="17" fill="${C.ink}"/>` +
  `<circle cx="${cx}" cy="146" r="8" fill="${C.rim}"/><circle cx="${cx}" cy="146" r="3" fill="${C.ink}"/>`;

/** The artwork on a 200×200 grid (everything inside the adaptive-icon safe circle at scale 1). */
const ART =
  '<g transform="translate(0 -12)">' +
  // Speed lines behind (it rides to the left).
  `<g stroke="${C.white}" stroke-width="5" stroke-linecap="round" opacity=".55">` +
  '<path d="M170 92 H190"/><path d="M174 106 H192"/><path d="M168 120 H186"/></g>' +
  wheel(146) +
  // The Dokoon mark as the box, sitting on the rack.
  `<svg x="110" y="40" width="60" height="60" viewBox="0 0 253.08 251.16">${MARK}</svg>` +
  `<rect x="106" y="100" width="66" height="6" rx="3" fill="${C.ink}"/>` +
  // Body shell, seat, floorboard, leg shield, column, handlebar, headlight, mudguard.
  '<path d="M78 128 Q82 108 106 106 H150 Q168 106 172 126 Q173 138 160 139 H90 Q78 139 78 128 Z" fill="url(#ciBody)"/>' +
  `<rect x="80" y="98" width="38" height="10" rx="5" fill="${C.ink}"/>` +
  '<rect x="60" y="132" width="44" height="9" rx="4.5" fill="url(#ciBody)"/>' +
  '<path d="M48 140 Q38 108 58 70 L72 74 Q60 106 68 136 Z" fill="url(#ciBody)"/>' +
  `<path d="M54 66 L76 60" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>` +
  `<circle cx="54" cy="80" r="6" fill="${C.hdFrom}"/><circle cx="53" cy="79" r="2.5" fill="${C.white}"/>` +
  wheel(56) +
  '<path d="M32 142 Q36 120 57 118 Q76 120 80 138 H71 Q68 128 57 128 Q44 128 42 142 Z" fill="url(#ciBody)"/>' +
  '</g>';

/**
 * w×h canvas; the 200-grid artwork fills `scale` of the shorter side.
 * `shape`: square | rounded | circle | none (transparent background, for the adaptive foreground).
 */
export function courierIconSvg(w, h, scale, shape) {
  const m = Math.min(w, h) * scale;
  const bg =
    shape === 'none'
      ? ''
      : shape === 'circle'
        ? `<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 2}" fill="url(#ciBg)"/>`
        : `<rect width="${w}" height="${h}" rx="${shape === 'rounded' ? Math.min(w, h) * 0.22 : 0}" fill="url(#ciBg)"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">` +
    `<defs>${DEFS}</defs>${bg}` +
    `<svg x="${(w - m) / 2}" y="${(h - m) / 2}" width="${m}" height="${m}" viewBox="0 0 200 200">${ART}</svg></svg>`
  );
}
