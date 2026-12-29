import { useCities } from '../../lib/publicData';
import { useSiteCity } from '../../lib/city';
import { useEffect, useState } from 'react';
import type { LatLng } from '@/api/types';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { FilterChip } from '@/components/library/FilterChip';
import { LocationPicker } from '@/components/library/LocationPicker';
import { config } from '@/config/env';
import { readJson, writeJson } from '@/lib/storage';
import { mapProviders } from '@/providers/map';
import { currentPosition, FALLBACK_CENTER } from '@/providers/map/geo';
import type { MapProvider, MapProviderId } from '@/providers/map/MapProvider';
import { useSiteAddresses } from '../../addresses/useSiteAddresses';
import { useSiteSession } from '../../auth/session';
import { PageContainer } from '../../components/PageContainer/PageContainer';
import { back } from '../../router/router';
import { validateAddress } from '../../validation/address';
import { siteApi } from '../../auth/session';
import s from './addresses.module.css';

const TITLES = ['خانه', 'محل کار', 'سایر'];
const MAPS: { id: MapProviderId; title: string }[] = [
  { id: 'neshan', title: 'نشان' },
  { id: 'balad', title: 'بلد' },
];
/** Same key as the app: the user's map choice. */
const MAP_KEY = 'dk-map';

/**
 * `/addresses/new` (KAN-152, screen-specs §3 addaddr): the user picks Neshan or Balad; if it does not load
 * the other one opens (D-156). Only coordinates are saved; no map, no point, no save. Zone check by the
 * server. Saving goes back to where the user came from (the list or checkout).
 */
export default function AddAddressPage({ providers = mapProviders }: { providers?: MapProvider[] }) {
  const user = useSiteSession((st) => st.user);
  const cities = useCities();
  const { cityId } = useSiteCity();
  const citiesLoading = cities.status === 'loading';
  const center = (cities.data?.find((c) => c.id === cityId) ?? cities.data?.[0])?.center ?? FALLBACK_CENTER;
  const [mapId, setMapId] = useState<MapProviderId>(() =>
    readJson<MapProviderId>(MAP_KEY, config.defaultMap),
  );
  const [picked, setLoc] = useState<LatLng | null>(null);
  // On a real map the customer must choose the point: the city center is nobody's address.
  const loc = picked ?? (config.drawnMap && !citiesLoading ? center : null);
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

  const lat = loc?.lat;
  const lng = loc?.lng;
  const locKey = `${lat},${lng}`;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let alive = true;
    siteApi()
      .GET('/geo/zone-check', { params: { query: { lat, lng } } })
      .then(({ data }) => alive && setZone({ at: locKey, inZone: !!data?.inZone }))
      .catch(() => alive && setZone({ at: locKey, inZone: false }));
    return () => {
      alive = false;
    };
  }, [lat, lng, locKey]);

  const zoneKnown = !!loc && zone?.at === locKey;
  const inZone = zoneKnown ? zone.inZone : true;
  const canSave = zoneKnown && zone.inZone && !busy;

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
          {citiesLoading ? (
            <p className={s.mapNote} role="status">
              در حال بارگذاری نقشه…
            </p>
          ) : (
            <LocationPicker
              value={loc}
              onChange={setLoc}
              center={center}
              preferred={mapId}
              providers={providers}
              showProvider
              inZone={inZone}
              locating={locating}
              onLocate={() => void locate()}
            />
          )}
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
