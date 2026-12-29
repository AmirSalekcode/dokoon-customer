/**
 * Placeholder-map coordinates for the registration pin. The shared MapPicker draws an illustrated map in
 * % of its box until the Neshan/Balad MapProvider is approved (D-51); we always store coordinates.
 */
import { apiBaseUrl } from '@/lib/apiBase';

export interface LatLng {
  lat: number;
  lng: number;
}
/** Center of the first active city (public `GET /cities`); null when it does not load. */
export async function cityCenter(): Promise<LatLng | null> {
  try {
    const res = await fetch(`${apiBaseUrl()}/cities`);
    const list = res.ok ? ((await res.json()) as { center?: LatLng }[]) : [];
    return list[0]?.center ?? null;
  } catch {
    return null;
  }
}
/** Map center until the city is known. */
export const CENTER: LatLng = { lat: 32.0089, lng: 51.8668 };
/** The illustrated map spans ±SPAN/2 degrees around the center. */
const SPAN = 0.08;

const clamp = (v: number) => Math.min(100, Math.max(0, v));
export const toPct = (p: LatLng, c: LatLng = CENTER) => ({
  x: clamp(50 + ((p.lng - c.lng) / SPAN) * 100),
  y: clamp(50 - ((p.lat - c.lat) / SPAN) * 100),
});
export const fromPct = (x: number, y: number, c: LatLng = CENTER): LatLng => ({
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
