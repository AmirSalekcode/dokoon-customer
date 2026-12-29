import { config } from '@/config/env';
import { fakeMapProviders } from './fakeMap';
import { baladProvider, neshanProvider } from './live';
import type { MapProvider } from './MapProvider';

/**
 * Neshan and Balad (D-263). Only mock builds and unit tests get the drawn map: its points are not real
 * places, so a real build without keys says the map did not open instead of saving a wrong address.
 */
export const mapProviders: MapProvider[] = config.drawnMap
  ? fakeMapProviders
  : [neshanProvider, baladProvider];
