import sprite from '@/assets/art-sprite.svg?raw';
import { LOGO_SPRITE } from '@/brand/logo.generated';

/**
 * Mount once at the app root: provides the dk-* illustration symbols and the brand symbols
 * (dk-logo, dk-mark, dk-app-symbol; generated from brand/logo by `npm run brand:apply`).
 * Must NOT be display:none — Chrome drops gradients referenced from hidden SVG defs.
 * The sprite <svg> itself is 0×0 and absolutely positioned.
 */
export function ArtSprite() {
  return <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: sprite + LOGO_SPRITE }} />;
}
