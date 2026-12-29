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
