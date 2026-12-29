import type { Map as GlMap, Marker as GlMarker, MapOptions } from 'maplibre-gl';
import { config } from '@/config/env';
import type { LatLng } from '@/api/types';
import type { MapHandle, MapMountOptions, MapProvider } from './MapProvider';
import s from './live.module.css';

/** A map that has not opened by now counts as failed, so the other provider gets its turn. */
const OPEN_TIMEOUT_MS = 15_000;
const SVG = 'http://www.w3.org/2000/svg';

const LOCALE = {
  'Map.Title': 'نقشه؛ با کلیدهای جهت حرکت کنید و با Enter محل را انتخاب کنید',
  'Marker.Title': 'محل انتخاب‌شده',
  'AttributionControl.ToggleAttribution': 'منبع نقشه',
};

/** Coordinates are stored with six decimals (about 10 cm). */
const round = (n: number) => +n.toFixed(6);
const toPoint = (p: { lat: number; lng: number }): LatLng => ({ lat: round(p.lat), lng: round(p.lng) });

function pinElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = s.pin;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const drop = document.createElementNS(SVG, 'path');
  drop.setAttribute('d', 'M12 23s8-7 8-13a8 8 0 1 0-16 0c0 6 8 13 8 13z');
  const dot = document.createElementNS(SVG, 'circle');
  dot.setAttribute('cx', '12');
  dot.setAttribute('cy', '10');
  dot.setAttribute('r', '3.2');
  svg.append(drop, dot);
  el.append(svg);
  return el;
}

/** Options both providers share. Coordinates are `[lng, lat]` in MapLibre. */
const baseOptions = (el: HTMLElement, o: MapMountOptions): Omit<MapOptions, 'style'> => ({
  container: el,
  center: [o.center.lng, o.center.lat],
  zoom: o.zoom,
  dragRotate: false,
  pitchWithRotate: false,
  touchPitch: false,
  locale: LOCALE,
});

/** Waits until the map is really shown, then answers taps, Enter and pin drags with coordinates. */
export function attach(map: GlMap, Marker: typeof GlMarker, o: MapMountOptions): Promise<MapHandle> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let open = false;
    const fail = (e: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      map.remove();
      reject(e instanceof Error ? e : new Error('map failed to load'));
    };
    const timer = setTimeout(() => fail(new Error('map timed out')), OPEN_TIMEOUT_MS);
    // No style or a refused key means this provider is not usable now. Any other error is a single tile on a
    // weak connection: the map still opens, or the time limit above ends it.
    let styled = false;
    map.on('style.load', () => (styled = true));
    map.on('error', ({ error }) => {
      const { status } = error as { status?: number };
      if (!styled || status === 401 || status === 403) fail(error);
    });
    map.on('load', () => {
      if (settled) return;
      settled = true;
      open = true;
      clearTimeout(timer);
      resolve(handle);
    });

    map.touchZoomRotate.disableRotation();
    // A blank map that is still loading must not take a point: it may not even be at the right city yet.
    const pick = (p: { lat: number; lng: number }) => open && o.onPick?.(toPoint(p));
    map.on('click', (e) => pick(e.lngLat));
    map.on('moveend', () => o.onCenterChange?.(toPoint(map.getCenter())));
    map.getCanvas().addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      pick(map.getCenter());
    });

    const el = pinElement();
    const marker = new Marker({ element: el, anchor: 'bottom', draggable: true });
    marker.on('dragend', () => pick(marker.getLngLat()));
    let shown = false;
    const handle: MapHandle = {
      setCenter: (c) => map.jumpTo({ center: [c.lng, c.lat] }),
      getCenter: () => toPoint(map.getCenter()),
      setPin: (p, ok) => {
        el.classList.toggle(s.bad, !ok);
        if (!p) {
          marker.remove();
          shown = false;
          return;
        }
        marker.setLngLat([p.lng, p.lat]);
        if (!shown) marker.addTo(map);
        shown = true;
        if (!map.getBounds().contains([p.lng, p.lat])) map.jumpTo({ center: [p.lng, p.lat] });
      },
      destroy: () => map.remove(),
    };
  });
}

/** Neshan: its own MapLibre build, which adds the key to the tiles and shows Neshan's logo and copyright. */
export const neshanProvider: MapProvider = {
  id: 'neshan',
  title: 'نشان',
  isAvailable: async () => !!config.maps.neshanKey,
  mount: async (el, o) => {
    const [{ default: gl }] = await Promise.all([
      import('@neshan-maps-platform/maplibre-sdk'),
      import('@neshan-maps-platform/maplibre-sdk/style.css'),
    ]);
    const map = new gl.Map({
      ...baseOptions(el, o),
      style: 'https://static.neshan.org/sdk/maplibre/styles/light.json',
      apiKey: config.maps.neshanKey ?? '',
    });
    return attach(map, gl.Marker, o);
  },
};

/** Balad: plain MapLibre with Balad's style; the Balad and OpenStreetMap copyright must stay visible. */
export const baladProvider: MapProvider = {
  id: 'balad',
  title: 'بلد',
  isAvailable: async () => !!config.maps.baladKey,
  mount: async (el, o) => {
    const [gl, worker] = await Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ]);
    gl.setWorkerUrl(worker.default);
    const map = new gl.Map({
      ...baseOptions(el, o),
      style: `https://tile-vector.services.balad.ir/styles/vector.json?api_key=${encodeURIComponent(config.maps.baladKey ?? '')}`,
      attributionControl: { compact: false },
    });
    return attach(map, gl.Marker, o);
  },
};
