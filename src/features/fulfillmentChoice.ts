import { create } from 'zustand';
import type { FulfillmentType } from '@/api/types';

/**
 * The customer's «روش تحویل» choice (KAN-263), shared by the app and the site. Kept in memory per restaurant,
 * so leaving checkout to add an address or coming back from a failed payment keeps it, while an order from
 * another restaurant starts again with delivery preselected (D-222 ③). Not persisted.
 */
interface FulfillmentChoiceState {
  restaurantId: string;
  type: FulfillmentType;
  set: (restaurantId: string, type: FulfillmentType) => void;
}

export const useFulfillmentChoice = create<FulfillmentChoiceState>((set) => ({
  restaurantId: '',
  type: 'DELIVERY',
  set: (restaurantId, type) => set({ restaurantId, type }),
}));

/** The choice for this restaurant; delivery when none was made for it. */
export const chosenFulfillment = (
  s: Pick<FulfillmentChoiceState, 'restaurantId' | 'type'>,
  restaurantId: string,
) => (s.restaurantId === restaurantId ? s.type : 'DELIVERY');

/**
 * Forget the choice for this restaurant. A reorder (KAN-264) starts from the restaurant's CURRENT settings,
 * never from the method an earlier order or checkout used: the next checkout preselects delivery, or pickup
 * when the restaurant has no courier any more (D-224 ③).
 */
export function resetFulfillmentChoice(restaurantId: string) {
  const s = useFulfillmentChoice.getState();
  if (s.restaurantId === restaurantId) s.set('', 'DELIVERY');
}
