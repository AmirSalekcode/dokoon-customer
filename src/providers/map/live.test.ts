import type { Map as GlMap, Marker as GlMarker } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';
import { attach } from './live';

type Fn = (e?: unknown) => void;
/** The parts of a MapLibre map that `attach` uses. */
function fakeGl() {
  const on: Record<string, Fn> = {};
  const canvas = document.createElement('canvas');
  const map = {
    on: (k: string, f: Fn) => (on[k] = f),
    remove: vi.fn(),
    jumpTo: vi.fn(),
    touchZoomRotate: { disableRotation: vi.fn() },
    getCanvas: () => canvas,
    getCenter: () => ({ lat: 32.85, lng: 53.1 }),
    getBounds: () => ({ contains: () => false }),
  };
  const marker = {
    on: (k: string, f: Fn) => (on[k] = f),
    setLngLat: vi.fn(),
    addTo: vi.fn(),
    remove: vi.fn(),
    getLngLat: () => ({ lat: 1.23456789, lng: 2.3456789 }),
  };
  const Marker = function () {
    return marker;
  };
  return { on, canvas, map, marker, args: [map, Marker] as unknown as [GlMap, typeof GlMarker] };
}
const opts = { center: { lat: 32.85, lng: 53.1 }, zoom: 14 };

describe('real map adapter (D-263)', () => {
  it('reports a tap, Enter and a pin drag as rounded coordinates', async () => {
    const g = fakeGl();
    const onPick = vi.fn();
    const opened = attach(...g.args, { ...opts, onPick });
    g.on.load();
    await opened;
    g.on.click({ lngLat: { lat: 32.8612345678, lng: 53.0912345678 } });
    g.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    g.on.dragend();
    expect(onPick.mock.calls.map((c) => c[0])).toEqual([
      { lat: 32.861235, lng: 53.091235 },
      { lat: 32.85, lng: 53.1 },
      { lat: 1.234568, lng: 2.345679 },
    ]);
  });

  it('ignores a tap on the blank map before it has opened', async () => {
    const g = fakeGl();
    const onPick = vi.fn();
    const opened = attach(...g.args, { ...opts, onPick });
    g.on.click({ lngLat: { lat: 32.86, lng: 53.09 } });
    expect(onPick).not.toHaveBeenCalled();
    g.on.load();
    await opened;
    g.on.click({ lngLat: { lat: 32.86, lng: 53.09 } });
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('a missing style or a refused key closes it, so the other provider is tried', async () => {
    const noStyle = fakeGl();
    const first = attach(...noStyle.args, opts);
    noStyle.on.error({ error: new Error('no style') });
    await expect(first).rejects.toThrow('no style');
    expect(noStyle.map.remove).toHaveBeenCalled();

    const refused = fakeGl();
    const second = attach(...refused.args, opts);
    refused.on['style.load']();
    refused.on.error({ error: Object.assign(new Error('refused'), { status: 403 }) });
    await expect(second).rejects.toThrow('refused');
  });

  it('a lost tile keeps the map, before and after it has opened', async () => {
    const g = fakeGl();
    const opened = attach(...g.args, opts);
    g.on['style.load']();
    g.on.error({ error: new Error('tile') });
    g.on.load();
    await opened;
    g.on.error({ error: Object.assign(new Error('tile'), { status: 403 }) });
    expect(g.map.remove).not.toHaveBeenCalled();
  });

  it('puts the pin at [lng, lat] and moves to it when it is out of view', async () => {
    const g = fakeGl();
    const opened = attach(...g.args, opts);
    g.on.load();
    (await opened).setPin({ lat: 32.9, lng: 53.2 }, true);
    expect(g.marker.setLngLat).toHaveBeenCalledWith([53.2, 32.9]);
    expect(g.map.jumpTo).toHaveBeenCalledWith({ center: [53.2, 32.9] });
  });
});
