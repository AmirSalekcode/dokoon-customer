import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/api/types';
import { config, type MapId } from '@/config/env';
import { mapProviders } from '@/providers/map';
import { fromPct, toPct } from '@/providers/map/geo';
import type { MapHandle, MapProvider } from '@/providers/map/MapProvider';
import { openMap } from '@/providers/map/openMap';
import { MapPicker, type MapPickerProps } from './MapPicker';
import s from './MapPicker.module.css';

export interface LocationPickerProps extends Pick<
  MapPickerProps,
  'inZone' | 'locating' | 'onLocate' | 'label' | 'emptyHint' | 'zoneLabel'
> {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  /** Where the map opens; it follows a later change while no point is chosen. */
  center: LatLng;
  /** The map the user picked (Neshan or Balad); if it does not open, the other one is used. */
  preferred?: MapId;
  /** Always name the open map; otherwise only when the other one had to be used. */
  showProvider?: boolean;
  providers?: MapProvider[];
}

type State =
  | { status: 'loading' }
  | { status: 'ready'; title: string; fellBack: boolean; drawn: boolean }
  | { status: 'failed' };

/** Choose a point on the Neshan or Balad map (rule 9). Only coordinates leave this component. */
export function LocationPicker({
  value,
  onChange,
  center,
  preferred = config.defaultMap,
  showProvider,
  providers = mapProviders,
  inZone = true,
  ...ui
}: LocationPickerProps) {
  const drawn = providers.every((p) => p.drawn);
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<MapHandle | null>(null);
  const latest = useRef({ value, onChange, center, inZone });
  useEffect(() => {
    latest.current = { value, onChange, center, inZone };
  });
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    // Its own element per opening: a map that is still closing never shares it with the next one.
    const box = document.createElement('div');
    box.className = s.canvas;
    el.append(box);
    setState({ status: 'loading' });
    void openMap(providers, preferred, box, {
      center: latest.current.value ?? latest.current.center,
      zoom: 14,
      onPick: (p) => latest.current.onChange(p),
    }).then((r) => {
      if (!alive) return r.ok && r.handle.destroy();
      if (!r.ok) return setState({ status: 'failed' });
      handle.current = r.handle;
      const now = latest.current;
      if (now.value) r.handle.setPin(now.value, now.inZone);
      else r.handle.setCenter(now.center);
      setState({ status: 'ready', title: r.title, fellBack: r.fellBack, drawn });
    });
    return () => {
      alive = false;
      handle.current?.destroy();
      handle.current = null;
      box.remove();
    };
  }, [providers, preferred, attempt, drawn]);

  const { lat, lng } = value ?? {};
  useEffect(() => {
    handle.current?.setPin(lat === undefined || lng === undefined ? null : { lat, lng }, inZone);
  }, [lat, lng, inZone]);
  useEffect(() => {
    if (!latest.current.value) handle.current?.setCenter({ lat: center.lat, lng: center.lng });
  }, [center.lat, center.lng]);

  const pin = value ? toPct(value, center) : { x: -1, y: -1 };
  const wanted = providers.find((p) => p.id === preferred)?.title;
  const note =
    state.status === 'loading'
      ? 'در حال بارگذاری نقشه…'
      : state.status === 'ready' && state.fellBack
        ? `نقشه‌ی ${wanted} بارگذاری نشد؛ نقشه‌ی ${state.title} باز شد.`
        : state.status === 'ready' && showProvider
          ? `نقشه‌ی ${state.title}`
          : '';

  return (
    <div className={s.wrap}>
      <MapPicker
        {...ui}
        pinX={pin.x}
        pinY={pin.y}
        inZone={inZone}
        host={host}
        live={!drawn}
        providerTitle={drawn && state.status === 'ready' ? state.title : undefined}
        onPick={drawn ? (x, y) => onChange(fromPct(x, y, center)) : undefined}
      />
      {state.status === 'failed' ? (
        <p className={s.failed} role="alert">
          نقشه بارگذاری نشد. اتصال را بررسی کنید و دوباره تلاش کنید.
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            تلاش دوباره
          </button>
        </p>
      ) : (
        <p className={s.note} role="status">
          {drawn && !showProvider ? '' : note}
        </p>
      )}
    </div>
  );
}
