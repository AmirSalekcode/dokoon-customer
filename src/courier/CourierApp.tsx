import { CourierShell } from './shell/CourierShell';
import { EntrySplash } from '@/components/library/EntrySplash';
import { ScooterCourier } from './shell/ScooterCourier';

/**
 * Courier app root (KAN-85 entry): the shell owns navigation, overlays, toasts and the offline page.
 * The entry animation plays on top once per launch while the shell boots underneath.
 */
export function CourierApp() {
  return (
    <>
      <CourierShell />
      <EntrySplash
        character={<ScooterCourier />}
        name="دکون"
        accent="پیک"
        tagline="سفارش بگیر، برسان، درآمد ببین"
        motion="ride"
      />
    </>
  );
}
