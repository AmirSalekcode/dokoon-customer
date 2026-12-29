import type { LatLng } from '@/api/types';

/** Nain, the first active city; used only while (or when) the city list does not load. */
export const FALLBACK_CENTER: LatLng = { lat: 32.85282, lng: 53.10632 };

/** The drawn map spans ±SPAN/2 degrees around its center. */
const SPAN = 0.08;
const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** Coordinates ↔ % of the drawn map's box. The real maps report coordinates themselves. */
export const toPct = (p: LatLng, c: LatLng) => ({
  x: clamp(50 + ((p.lng - c.lng) / SPAN) * 100),
  y: clamp(50 - ((p.lat - c.lat) / SPAN) * 100),
});
export const fromPct = (x: number, y: number, c: LatLng): LatLng => ({
  lat: +(c.lat + ((50 - y) / 100) * SPAN).toFixed(6),
  lng: +(c.lng + ((x - 50) / 100) * SPAN).toFixed(6),
});

export function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { timeout: 10000, maximumAge: 60000 },
    );
  });
}
