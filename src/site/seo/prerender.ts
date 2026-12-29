import { ROUTES, type RouteName } from '../router/routes';
import { buildHead, jsonForScript, type Head } from './head';
import { sitemapPaths } from './pageMeta';
import { BRAND } from '../../brand/index';

/**
 * Build-time prerendering of the head (KAN-242). Crawlers that do not run JavaScript and link previews
 * (Telegram, WhatsApp, X) only read the HTML the server sends, so every static public page gets its own copy
 * of the shell with its own title, description, canonical, OpenGraph, Twitter, robots and JSON-LD. The body
 * stays the SPA shell; the app takes over as usual. Dynamic pages (a restaurant, a campaign) are served the
 * generic shell (see the release checklist for the options to give them their own preview).
 */

/** Tags of the template the prerender replaces (all on our own `site.html`, never user content). */
const OWN_TAGS = [
  /\s*<meta\s+name="description"[\s\S]*?\/>/g,
  /\s*<meta\s+name="robots"[\s\S]*?\/>/g,
  /\s*<meta\s+property="og:[\s\S]*?\/>/g,
  /\s*<meta\s+name="twitter:[\s\S]*?\/>/g,
  /\s*<link\s+rel="canonical"[\s\S]*?\/>/g,
  /\s*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/g,
];

const attr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const strip = (html: string) => OWN_TAGS.reduce((h, re) => h.replace(re, ''), html);

/**
 * The shell with Google Search Console's ownership tag. `value` is the token or the whole tag as Google shows
 * it; empty = no tag, anything else that is not a token fails the build instead of a silent failed check.
 */
export function withGoogleVerification(html: string, value: string | undefined): string {
  const text = value?.trim();
  if (!text) return html;
  const token = /content=["']([^"']+)["']/.exec(text)?.[1] ?? text;
  if (!/^[\w-]{20,100}$/.test(token))
    throw new Error('VITE_SITE_GOOGLE_VERIFICATION is not a Search Console token');
  return html.replace('</head>', `  <meta name="google-site-verification" content="${token}" />\n  </head>`);
}

/** The shell with `head` written into it. */
export function withHead(html: string, head: Head): string {
  const tags = [
    `<meta name="description" content="${attr(head.description)}" />`,
    `<meta name="robots" content="${attr(head.robots)}" />`,
    `<link rel="canonical" href="${attr(head.canonical)}" />`,
    ...Object.entries(head.og).map(([k, v]) => `<meta property="${k}" content="${attr(v)}" />`),
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    ...Object.entries(head.twitter).map(([k, v]) => `<meta name="${k}" content="${attr(v)}" />`),
    ...head.jsonLd.map((ld) => `<script type="application/ld+json">${jsonForScript(ld)}</script>`),
  ];
  return strip(html)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${attr(head.title)}</title>`)
    .replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
}

/**
 * The fallback shell for every page that is not prerendered: brand title and description, no canonical and no
 * `og:url` (it would point every such page at the home page); `noindex` in a demo build.
 */
export function fallbackShell(html: string, origin: string, noindex: boolean): string {
  const home = buildHead({ name: 'home', params: {}, query: {} }, origin, {}, { noindexAll: noindex });
  return withHead(html, {
    ...home,
    title: BRAND.name,
    canonical: '',
    robots: noindex ? 'noindex, nofollow' : '',
    og: Object.fromEntries(Object.entries(home.og).filter(([k]) => k !== 'og:url')),
    jsonLd: [],
  })
    .replace(/\s*<link rel="canonical" href="" \/>/, '')
    .replace(/\s*<meta name="robots" content="" \/>/, '');
}

/** File name of a prerendered path: `/` → `index.html`, `/about` → `about.html`. */
export const fileOf = (path: string) => (path === '/' ? 'index.html' : `${path.slice(1)}.html`);

/** Every static indexed page with its prerendered HTML. */
export function prerenderPages(
  html: string,
  origin: string,
  noindex: boolean,
): { fileName: string; source: string }[] {
  return sitemapPaths().map((path) => {
    const name = (Object.keys(ROUTES) as RouteName[]).find((n) => ROUTES[n].path === path)!;
    const head = buildHead({ name, params: {}, query: {} }, origin, {}, { noindexAll: noindex });
    return { fileName: fileOf(path), source: withHead(html, head) };
  });
}

/** nginx regexes of every route of the site (`:id` = one segment); any other path is a real 404. */
export const routeRegexes = (): string[] =>
  (Object.keys(ROUTES) as RouteName[]).map(
    (n) => `^${ROUTES[n].path.replace(/:\w+/g, '[^/]+').replace(/\//g, '\\/')}${n === 'home' ? '' : '\\/?'}$`,
  );

/** Whether a path is a page of the site (any route, public or not). */
export const isSitePath = (path: string) => routeRegexes().some((re) => new RegExp(re).test(path));
