import { create } from 'zustand';
import type { Address, LatLng } from '@/api/types';
import { readJson, writeJson } from '@/lib/storage';

/**
 * Where the customer wants the food (D-260): the point of the chosen address, sent as lat/lng with the
 * restaurant lists so the server can answer with the real delivery fee, distance and range. Remembered on
 * this device next to the chosen address id and removed with it (sign-out).
 */
const KEY = 'dk-place';
export const usePlace = create<{ place: LatLng | null }>(() => ({
  place: readJson<LatLng | null>(KEY, null),
}));

interface Chosen {
  list: Address[];
  selectedId: string | null;
}
/** Called by the address stores on every change. */
export function rememberPlace({ list, selectedId }: Chosen) {
  const chosen = list.find((a) => a.id === selectedId);
  // The id is known before the list has loaded: keep the remembered point.
  if (selectedId && !chosen) return;
  const place = chosen?.location ?? null;
  const old = usePlace.getState().place;
  if (old?.lat === place?.lat && old?.lng === place?.lng) return;
  writeJson(KEY, place);
  usePlace.setState({ place });
}

/** `query` for GET /home, /restaurants and /search; `key` makes the list load again when the point changes. */
export function usePlaceQuery(): { query: Partial<LatLng>; key: string } {
  const place = usePlace((st) => st.place);
  return place
    ? { query: { lat: place.lat, lng: place.lng }, key: `${place.lat},${place.lng}` }
    : { query: {}, key: '' };
}
