const SCHEMES = /^(?:https?|tel|mailto):/i;
/** In-site path or anchor. `//host` and `/\host` are other origins, so they are not in-site. */
const LOCAL = /^(?:#|\/(?![/\\]))/;

/** The address if it is safe to put in an `href`, otherwise undefined. */
export function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return LOCAL.test(url) || SCHEMES.test(url) ? url : undefined;
}
