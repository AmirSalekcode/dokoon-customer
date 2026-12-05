import {
  mountWithFallback,
  type MapHandle,
  type MapMountOptions,
  type MapProvider,
  type MapProviderId,
} from '@/providers/map/MapProvider';

export type OpenedMap =
  { ok: true; used: MapProviderId; title: string; fellBack: boolean; handle: MapHandle } | { ok: false };

/**
 * Opens the map the user picked (Neshan or Balad, D-156); if it does not load, the other one. The caller
 * keeps only the coordinates the map reports, never a provider's place id.
 */
export async function openMap(
  providers: MapProvider[],
  picked: MapProviderId,
  el: HTMLElement,
  opts: MapMountOptions,
): Promise<OpenedMap> {
  try {
    const { provider, handle } = await mountWithFallback(providers, picked, el, opts);
    return { ok: true, used: provider.id, title: provider.title, fellBack: provider.id !== picked, handle };
  } catch {
    return { ok: false };
  }
}
