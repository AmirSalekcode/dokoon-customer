import { useCities } from '../../lib/publicData';
import { useSiteCity } from '../../lib/city';
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/api/types';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { FilterChip } from '@/components/library/FilterChip';
import { MapPicker } from '@/components/library/MapPicker';
import { config } from '@/config/env';
import { readJson, writeJson } from '@/lib/storage';
import type { MapProvider, MapProviderId } from '@/providers/map/MapProvider';
import { siteMapProviders } from '../../addresses/mapProviders';
import { openMap } from '../../addresses/siteMap';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { useSiteSession } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back } from '../../router/router';
import { validateAddress } from '../../validation/address';
import { siteApi } from '../../auth/session';
import s from './addresses.module.css';

/** City centre the map opens on (Shahreza, as in the app) until a city's own centre is known. */
/** Only when the cities do not load; otherwise the map opens on the visitor's city. */
const DEFAULT_CENTER: LatLng = { lat: 32.0089, lng: 51.8668 };
/** The drawn map spans ±SPAN/2 degrees around the centre. */
const SPAN = 0.08;
const TITLES = ['خانه', 'محل کار', 'سایر'];
const MAPS: { id: MapProviderId; title: string }[] = [
  { id: 'neshan', title: 'نشان' },
  { id: 'balad', title: 'بلد' },
];
/** Same key as the app: the user's map choice. */
const MAP_KEY = 'dk-map';

const toPct = (p: LatLng, c: LatLng) => ({
  x: Math.min(100, Math.max(0, 50 + ((p.lng - c.lng) / SPAN) * 100)),
  y: Math.min(100, Math.max(0, 50 - ((p.lat - c.lat) / SPAN) * 100)),
});
const fromPct = (x: number, y: number, c: LatLng): LatLng => ({
  lat: +(c.lat + ((50 - y) / 100) * SPAN).toFixed(6),
  lng: +(c.lng + ((x - 50) / 100) * SPAN).toFixed(6),
});

function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { timeout: 10000, maximumAge: 60000 },
    );
  });
}

type MapState =
  { status: 'loading' } | { status: 'ready'; title: string; fellBack: string } | { status: 'failed' };

/**
 * `/addresses/new` (KAN-152, screen-specs §3 addaddr): the user picks Neshan or Balad; if it does not load
 * the other one opens (D-156). Only coordinates are saved; no map, no point, no save. Zone check by the
 * server. Saving goes back to where the user came from (the list or checkout).
 */
export default function AddAddressPage({ providers = siteMapProviders }: { providers?: MapProvider[] }) {
  const user = useSiteSession((st) => st.user);
  const cities = useCities();
  const { cityId } = useSiteCity();
  const citiesLoading = cities.status === 'loading';
  const center = (cities.data?.find((c) => c.id === cityId) ?? cities.data?.[0])?.center ?? DEFAULT_CENTER;
  const { lat: cLat, lng: cLng } = center;
  const host = useRef<HTMLDivElement>(null);
  const [mapId, setMapId] = useState<MapProviderId>(() =>
    readJson<MapProviderId>(MAP_KEY, config.defaultMap),
  );
  const [map, setMap] = useState<MapState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [loc, setLoc] = useState<LatLng | null>(null);
  const [zone, setZone] = useState<{ at: string; inZone: boolean } | null>(null);
  const [locating, setLocating] = useState(false);
  const [title, setTitle] = useState(TITLES[0]);
  const [fullText, setFullText] = useState('');
  const [plaque, setPlaque] = useState('');
  const [unit, setUnit] = useState('');
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const el = host.current;
    if (!el || citiesLoading) return;
    let alive = true;
    let destroy = () => {};
    setMap({ status: 'loading' });
    void openMap(providers, mapId, el, { center: { lat: cLat, lng: cLng }, zoom: 15 }).then((r) => {
      if (!alive) return r.ok && r.handle.destroy();
      if (!r.ok) return setMap({ status: 'failed' });
      destroy = () => r.handle.destroy();
      setMap({
        status: 'ready',
        title: r.title,
        fellBack: r.fellBack ? (MAPS.find((m) => m.id === mapId)?.title ?? '') : '',
      });
      setLoc((cur) => cur ?? r.handle.getCenter());
    });
    return () => {
      alive = false;
      destroy();
    };
  }, [mapId, providers, attempt, citiesLoading, cLat, cLng]);

  const locKey = loc ? `${loc.lat},${loc.lng}` : '';
  useEffect(() => {
    if (!loc) return;
    let alive = true;
    siteApi()
      .GET('/geo/zone-check', { params: { query: { lat: loc.lat, lng: loc.lng } } })
      .then(({ data }) => alive && setZone({ at: locKey, inZone: !!data?.inZone }))
      .catch(() => alive && setZone({ at: locKey, inZone: false }));
    return () => {
      alive = false;
    };
  }, [loc, locKey]);

  const zoneKnown = !!loc && zone?.at === locKey;
  const inZone = zoneKnown ? zone.inZone : true;
  const canSave = zoneKnown && zone.inZone && !busy;
  const pin = loc ? toPct(loc, center) : { x: -1, y: -1 };

  const pickMap = (id: MapProviderId) => {
    setMapId(id);
    writeJson(MAP_KEY, id);
  };

  const locate = async () => {
    setLocating(true);
    try {
      setLoc(await currentPosition());
    } catch {
      setError('دسترسی به موقعیت ممکن نشد؛ محل را روی نقشه مشخص کنید.');
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    const v = validateAddress({
      title,
      fullText,
      plaque,
      unit,
      recipientName: name,
      recipientPhone: phone,
      location: loc,
    });
    setErrors(v.ok ? {} : v.errors);
    setError('');
    if (!v.ok) return;
    setBusy(true);
    const r = await useSiteAddresses.getState().add(v.body);
    setBusy(false);
    if (r.ok) back();
    else setError(r.message);
  };

  return (
    <PageContainer className={s.page}>
      <h1 className={s.title}>افزودن آدرس</h1>
      <div className={s.form}>
        <div className={s.mapCol}>
          <div role="radiogroup" aria-label="سرویس نقشه" className={s.maps}>
            {MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={mapId === m.id}
                className={[s.map, mapId === m.id && s.on].filter(Boolean).join(' ')}
                onClick={() => pickMap(m.id)}
              >
                {m.title}
              </button>
            ))}
          </div>
          <div ref={host} className={s.mapHost}>
            {map.status === 'failed' ? (
              <p className={s.alert} role="alert">
                نقشه بارگذاری نشد. اتصال را بررسی کنید و دوباره تلاش کنید.
                <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                  تلاش دوباره
                </button>
              </p>
            ) : (
              <MapPicker
                pinX={pin.x}
                pinY={pin.y}
                inZone={inZone}
                locating={locating}
                providerTitle={map.status === 'ready' ? map.title : undefined}
                onPick={loc || map.status === 'ready' ? (x, y) => setLoc(fromPct(x, y, center)) : undefined}
                onLocate={() => void locate()}
              />
            )}
          </div>
          <p className={s.mapNote} role="status">
            {map.status === 'ready'
              ? map.fellBack
                ? `نقشه‌ی ${map.fellBack} بارگذاری نشد؛ نقشه‌ی ${map.title} باز شد.`
                : `نقشه‌ی ${map.title}`
              : map.status === 'loading'
                ? 'در حال بارگذاری نقشه…'
                : ''}
          </p>
          {errors.location ? <p className={s.err}>{errors.location}</p> : null}
        </div>
        <div className={s.fields}>
          <div className={s.titles} role="group" aria-label="عنوان آدرس">
            {TITLES.map((t) => (
              <FilterChip key={t} label={t} selected={title === t} onPick={() => setTitle(t)} />
            ))}
          </div>
          <TextField
            label="آدرس کامل"
            value={fullText}
            onChange={setFullText}
            maxLength={200}
            error={errors.fullText}
          />
          <div className={s.pair}>
            <TextField
              label="پلاک"
              value={plaque}
              onChange={setPlaque}
              numeric
              maxDigits={5}
              error={errors.plaque}
            />
            <TextField
              label="واحد"
              value={unit}
              onChange={setUnit}
              numeric
              maxDigits={4}
              error={errors.unit}
            />
          </div>
          <TextField
            label="نام گیرنده"
            value={name}
            onChange={setName}
            autoComplete="name"
            error={errors.recipientName}
          />
          <TextField
            label="موبایل گیرنده"
            value={phone}
            onChange={setPhone}
            numeric
            maxDigits={11}
            autoComplete="tel"
            error={errors.recipientPhone}
          />
          {error ? (
            <p className={s.alert} role="alert">
              {error}
            </p>
          ) : null}
          <div className={s.dock}>
            <Button size="lg" block disabled={!canSave} onClick={() => void save()}>
              ذخیره‌ی آدرس
            </Button>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
