import { useSiteCity } from './city';
import { useCities } from './publicData';

/** Cities of `GET /cities` and the visitor's choice; the first city until one is picked (header, settings). */
export function useCityChoice() {
  const cities = useCities();
  const { cityId, setCity } = useSiteCity();
  const list = (cities.data ?? []).flatMap((c) => (c.id && c.name ? [{ id: c.id, name: c.name }] : []));
  const current = list.find((c) => c.id === cityId) ?? list[0];
  return { list, current, setCity };
}
