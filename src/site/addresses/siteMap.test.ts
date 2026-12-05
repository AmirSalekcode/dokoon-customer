import { describe, expect, it } from 'vitest';
import { createFakeMapProvider } from '@/providers/map/fakeMap';
import { openMap } from './siteMap';

// KAN-152 / D-156: the user picks Neshan or Balad; if it fails the other one is used. Only coordinates kept.
const center = { lat: 32, lng: 51.8 };

describe('openMap', () => {
  it('mounts the picked provider', async () => {
    const el = document.createElement('div');
    const r = await openMap([createFakeMapProvider('neshan'), createFakeMapProvider('balad')], 'balad', el, {
      center,
      zoom: 15,
    });
    expect(r).toMatchObject({ ok: true, used: 'balad', fellBack: false });
  });

  it('falls back to the other provider when the picked one fails to load', async () => {
    const el = document.createElement('div');
    const r = await openMap(
      [createFakeMapProvider('neshan', { failMount: true }), createFakeMapProvider('balad')],
      'neshan',
      el,
      { center, zoom: 15 },
    );
    expect(r).toMatchObject({ ok: true, used: 'balad', fellBack: true });
    expect(el.dataset.mapProvider).toBe('balad');
  });

  it('says so when no provider works', async () => {
    const r = await openMap(
      [
        createFakeMapProvider('neshan', { available: false }),
        createFakeMapProvider('balad', { failMount: true }),
      ],
      'neshan',
      document.createElement('div'),
      { center, zoom: 15 },
    );
    expect(r).toEqual({ ok: false });
  });
});
