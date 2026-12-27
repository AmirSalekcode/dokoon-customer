import { BRAND } from '@/brand';
import { LOGO } from '@/brand/logo-restaurant.generated';

/** The restaurant app's own logo (brand/logo/restaurant-logo.svg): its tile and the name, which follows --logo1. */
export function RestaurantLogo({ className, height = 24 }: { className?: string; height?: number }) {
  return (
    <svg
      className={className}
      viewBox={LOGO.viewBox}
      height={height}
      width={(height * LOGO.width) / LOGO.height}
      role="img"
      aria-label={BRAND.name}
      dangerouslySetInnerHTML={{ __html: LOGO.inner }}
    />
  );
}
