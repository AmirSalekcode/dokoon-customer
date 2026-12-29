import { useState } from 'react';
import { foodArt } from '@/lib/foodArt';
import s from './primitives.module.css';

/**
 * Food / category illustration. Accepts:
 *  - a prototype symbol id ("dk-burger") or "art:dk-burger" (mock data), rendered from the sprite;
 *  - a real image URL (API imageUrl/coverUrl), rendered as a lazy <img> with object-fit: cover.
 */
export interface ArtProps {
  src?: string | null;
  className?: string;
  /** Name of the food, restaurant or category: picks the drawing when there is no picture or it fails to load. */
  name?: string | null;
  /** Decorative by default. Pass alt for meaningful images. */
  alt?: string;
}

export function resolveArt(src?: string | null): { symbol: string } | { url: string } {
  if (!src) return { symbol: 'dk-all' };
  if (src.startsWith('art:')) return { symbol: src.slice(4) };
  if (src.startsWith('dk-')) return { symbol: src };
  return { url: src };
}

export function Art({ src, className, alt, name }: ArtProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const own = resolveArt(src);
  const fallback = { symbol: foodArt(name) ?? 'dk-all' };
  const r = !src || ('url' in own && own.url === failed) ? fallback : own;
  if ('url' in r) {
    return (
      <img
        className={[s.img, className].filter(Boolean).join(' ')}
        src={r.url}
        alt={alt ?? ''}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(r.url)}
      />
    );
  }
  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      aria-hidden={alt ? undefined : true}
      role={alt ? 'img' : undefined}
      aria-label={alt}
    >
      <use href={`#${r.symbol}`} />
    </svg>
  );
}
