// Reads the brand folder (`brand/`): the only source of the platform's name, domain and logos. Used by
// `npm run brand:apply` (scripts/brand/apply.mjs) and the icon generators. Guide: brand/README.md.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'brand');

export const brand = JSON.parse(readFileSync(path.join(dir, 'brand.json'), 'utf8'));
export const appName = {
  customer: brand.name,
  restaurant: `${brand.name} ${brand.appSuffix.restaurant}`,
  courier: `${brand.name} ${brand.appSuffix.courier}`,
};

/**
 * Required logo files. Optional: `restaurant-icon.svg` / `courier-icon.svg` replace the drawn icons (with
 * `…-icon-bleed.svg` for launchers that cut their own shape), `restaurant-logo.svg` / `courier-logo.svg` are
 * those apps' own full logos.
 */
export const LOGO_FILES = ['logo.svg', 'symbol.svg', 'app-icon.svg', 'app-icon-symbol.svg'];
const logoPath = (file) => path.join(dir, 'logo', file);
export const hasLogo = (file) => existsSync(logoPath(file));

/** Fingerprint of brand.json + brand/logo/*.svg (line endings ignored); stamped into the generated files. */
export function brandHash() {
  const hash = createHash('sha256');
  const logos = readdirSync(path.join(dir, 'logo')).filter((f) => f.endsWith('.svg'));
  for (const f of ['brand.json', ...logos.sort().map((l) => `logo/${l}`)])
    hash.update(f + '\n' + readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n'));
  return hash.digest('hex').slice(0, 16);
}

const PAINT = ['fill', 'stroke', 'stop-color'];
const lower = (list) => (list ?? []).map((c) => c.toLowerCase());
const BOTTOM = lower(brand.logo.themeColors.bottom);
const TOP = lower(brand.logo.themeColors.top);
const ACCENT = lower(brand.logo.accentColors);

/** Role of a logo colour (see `logo` in brand.json): `bottom` / `top` follow the theme, `accent` is the brand accent. */
export function colorRole(color) {
  const c = color.trim().toLowerCase();
  if (BOTTOM.includes(c)) return 'bottom';
  if (TOP.includes(c)) return 'top';
  return ACCENT.includes(c) ? 'accent' : null;
}

function applyDeclarations(el, css) {
  for (const decl of css.split(';')) {
    const at = decl.indexOf(':');
    if (at > 0)
      el.setAttribute(
        decl.slice(0, at).trim(),
        decl
          .slice(at + 1)
          .replace('!important', '')
          .trim(),
      );
  }
}

/**
 * One logo SVG as embeddable markup: Illustrator/Figma `<style>` rules and style attributes become plain
 * attributes (the site CSP blocks inline styles), ids get `prefix`, editor metadata is dropped.
 * `paint(role, color, attribute)` may return a replacement colour, or `{ class }`.
 */
export function readLogo(file, { prefix = 'b-', paint = () => null } = {}) {
  if (!hasLogo(file)) throw new Error(`brand/logo/${file} is missing (see brand/README.md)`);
  const fail = (why) => {
    throw new Error(`brand/logo/${file}: ${why}`);
  };
  const text = readFileSync(logoPath(file), 'utf8').replace(/<!DOCTYPE[^>]*>/i, '');
  let doc;
  try {
    doc = new JSDOM(text, { contentType: 'image/svg+xml' }).window.document;
  } catch (e) {
    fail(`not a valid SVG (${e.message})`);
  }
  const svg = doc.documentElement;
  if (svg.localName !== 'svg') fail('not an SVG file');
  if (doc.querySelector('text'))
    fail('contains live text; convert the text to outlines (paths) and export again');
  if (doc.querySelector('image')) fail('contains an embedded picture; export the logo as real vector shapes');
  if (doc.querySelector('script, foreignObject')) fail('contains scripts or HTML');

  // CSS classes → attributes. Only simple `.class` selectors exist in exported logos.
  for (const style of [...doc.querySelectorAll('style')]) {
    const css = style.textContent.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      for (const selector of selectors.split(',').map((s) => s.trim())) {
        if (!/^\.[\w-]+$/.test(selector)) fail(`unsupported CSS selector «${selector}»`);
        for (const el of doc.querySelectorAll(selector)) applyDeclarations(el, body);
      }
    style.remove();
  }
  for (const el of [...doc.querySelectorAll('title, desc, metadata')]) el.remove();

  const ref = (value) =>
    value.replace(/url\(\s*["']?#([^"')]+)["']?\s*\)/g, (_, id) => `url(#${prefix}${id})`);
  for (const el of [...svg.querySelectorAll('*')]) {
    if (/^(sodipodi|inkscape):/.test(el.nodeName)) {
      el.remove();
      continue;
    }
    const style = el.getAttribute('style');
    if (style) applyDeclarations(el, style);
    for (const name of ['style', 'class', 'data-name']) el.removeAttribute(name);
    for (const { name, value } of [...el.attributes]) {
      if (/^on/i.test(name)) fail(`contains a script attribute (${name})`);
      if (name === 'id') el.setAttribute('id', prefix + value);
      else if (name === 'href' || name === 'xlink:href') {
        if (!value.startsWith('#')) fail(`links to another file (${value})`);
        el.removeAttribute(name);
        el.setAttribute('href', `#${prefix}${value.slice(1)}`);
      } else if (value.includes('url(')) el.setAttribute(name, ref(value));
    }
    for (const attribute of PAINT) {
      const color = el.getAttribute(attribute);
      if (!color || color === 'none' || color.startsWith('url(')) continue;
      const next = paint(colorRole(color), color, attribute);
      if (!next) continue;
      if (typeof next === 'string') el.setAttribute(attribute, next);
      else {
        el.removeAttribute(attribute);
        el.setAttribute('class', [el.getAttribute('class'), next.class].filter(Boolean).join(' '));
      }
    }
  }

  const box =
    svg.getAttribute('viewBox') ??
    `0 0 ${parseFloat(svg.getAttribute('width'))} ${parseFloat(svg.getAttribute('height'))}`;
  const viewBox = box
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (viewBox.length !== 4 || viewBox.some(Number.isNaN)) fail('has no viewBox');
  const inner = svg.innerHTML
    .replace(/ xmlns(:\w+)?="[^"]*"/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim();
  return { inner, viewBox: viewBox.join(' '), width: viewBox[2], height: viewBox[3] };
}

/** A logo as an `<svg>` box to place inside another SVG. */
export const placeLogo = (logo, x, y, w, h = w) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${logo.viewBox}">${logo.inner}</svg>`;

/**
 * Restaurant / courier icon supplied by the designer (`restaurant-icon.svg`, `courier-icon.svg`: the full square
 * tile). Same shapes as the drawn icons; returns null when the file is not there.
 */
export function suppliedIcon(file, background, splash = background) {
  if (!hasLogo(file)) return null;
  const tile = readLogo(file, { prefix: 'si-' });
  const bleedFile = file.replace('.svg', '-bleed.svg');
  const bleed = hasLogo(bleedFile) ? readLogo(bleedFile, { prefix: 'sb-' }) : null;
  return (w, h, scale, shape) => {
    const side = Math.min(w, h);
    // A bleed drawing runs past its box; the splash shows the tile itself.
    const logo = bleed && shape !== 'rounded' && shape !== 'splash' ? bleed : tile;
    // The rounded tile is the icon itself; elsewhere the tile sits on its own background colour.
    const m = shape === 'rounded' ? side : side * scale;
    const bg =
      shape === 'square' || shape === 'splash'
        ? `<rect width="${w}" height="${h}" fill="${shape === 'splash' ? splash : background}"/>`
        : shape === 'circle'
          ? `<circle cx="${w / 2}" cy="${h / 2}" r="${side / 2}" fill="${background}"/>`
          : '';
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block">` +
      // Round icons are cut to their circle, so a bleed drawing cannot leave it.
      (shape === 'circle'
        ? `<clipPath id="sc"><circle cx="${w / 2}" cy="${h / 2}" r="${side / 2}"/></clipPath>`
        : '') +
      `${bg}<g${shape === 'circle' ? ' clip-path="url(#sc)"' : ''}>` +
      placeLogo(logo, (w - m) / 2, (h - m) / 2, m).replace(
        '<svg ',
        logo === bleed ? '<svg overflow="visible" ' : '<svg ',
      ) +
      '</g></svg>'
    );
  };
}
