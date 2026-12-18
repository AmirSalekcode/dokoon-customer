import { Button } from '@/components/base/Button';
import { Icon } from '@/components/primitives/Icon';
import type { MapProviderId } from '@/providers/map/MapProvider';
import { openNavigation } from '@/providers/map/navLinks';
import { toast } from '@/ui/toast';
import s from './PickupPlace.module.css';

export interface PickupPlaceProps {
  /** The restaurant's address, as the server sent it (`Quote.pickup` / `Order.pickup`). */
  address: string;
  location?: { lat?: number; lng?: number } | null;
}

const PROVIDERS: { id: MapProviderId; label: string }[] = [
  { id: 'neshan', label: 'مسیریابی با نشان' },
  { id: 'balad', label: 'مسیریابی با بلد' },
];

/**
 * Where a pickup order is collected (D-207, work order §1.4): the restaurant's address and routing in the
 * customer's own map app. The customer picks Neshan or Balad; if that one cannot be opened the other is
 * tried (rule 9, shared `navLinks`).
 */
export function PickupPlace({ address, location }: PickupPlaceProps) {
  const route = (provider: MapProviderId) => {
    const opened = openNavigation(provider, {
      address,
      ...(typeof location?.lat === 'number' && typeof location.lng === 'number'
        ? { lat: location.lat, lng: location.lng }
        : {}),
    });
    if (!opened) toast('مسیریاب باز نشد؛ آدرس را از همین‌جا بخوانید', 'warn');
  };
  return (
    <div className={s.box}>
      <p className={s.addr}>
        <Icon name="pin" size={20} />
        <span>{address}</span>
      </p>
      <div className={s.routes}>
        {PROVIDERS.map((p) => (
          <Button key={p.id} variant="secondary" onClick={() => route(p.id)}>
            {p.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
