/** An image address from the server only if it is http(s) (ROADMAP-ADMIN §2 «HTML»: links pass a safe-URL check). */
export function safeImageUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url, location.origin);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}
