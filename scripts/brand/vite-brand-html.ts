import type { Plugin } from 'vite';
import { APP_NAME, BRAND } from '../../src/brand/index';

const TOKENS: Record<string, string> = {
  '%BRAND_NAME%': BRAND.name,
  '%BRAND_DOMAIN%': BRAND.domain,
  '%APP_NAME_RESTAURANT%': APP_NAME.restaurant,
  '%APP_NAME_COURIER%': APP_NAME.courier,
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Fills the brand placeholders of an HTML shell (`%BRAND_NAME%` …) from brand/brand.json. */
export const fillBrand = (html: string) =>
  Object.entries(TOKENS).reduce((out, [token, value]) => out.replaceAll(token, escapeHtml(value)), html);

/** Vite plugin of all five entries: the HTML shells get the brand name in dev and in builds. */
export function brandHtml(): Plugin {
  return { name: 'brand-html', transformIndexHtml: { order: 'pre', handler: fillBrand } };
}
