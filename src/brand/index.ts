import brand from '../../brand/brand.json' with { type: 'json' };

/**
 * The platform's name and domain. The only source is `brand/brand.json` (with the logos in `brand/logo/`):
 * never write the name in code, use `BRAND.name`. `src/brand/brand.test.ts` fails on a hard-coded name.
 * How to rebrand: `brand/README.md`.
 */
export const BRAND = {
  /** Persian name shown to users. */
  name: brand.name,
  /** Latin name. */
  nameEn: brand.nameEn,
  /** Lower-case ASCII name for downloaded files. */
  slug: brand.slug,
  /** Root domain; the apps live on its subdomains. */
  domain: brand.domain,
} as const;

/** Installed name of every app (launcher, tab title, PWA manifest, Android label). */
export const APP_NAME = {
  customer: brand.name,
  site: brand.name,
  restaurant: `${brand.name} ${brand.appSuffix.restaurant}`,
  courier: `${brand.name} ${brand.appSuffix.courier}`,
} as const;
