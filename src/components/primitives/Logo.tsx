import { BRAND } from '@/brand';
import { LOGO_BOX } from '@/brand/logo.generated';

/** Brand logo (brand/logo/logo.svg) from the sprite; colors follow --logo1/--logo2 so it flips in dark theme. */
export function Logo({ className, height = 24 }: { className?: string; height?: number }) {
  return (
    <svg
      className={className}
      viewBox={LOGO_BOX.viewBox}
      height={height}
      width={(height * LOGO_BOX.width) / LOGO_BOX.height}
      role="img"
      aria-label={BRAND.name}
    >
      <use href="#dk-logo" />
    </svg>
  );
}
