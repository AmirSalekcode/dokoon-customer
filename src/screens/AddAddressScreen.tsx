import { useLaunch } from '@/auth/flow';
import { unwrap, useApi } from '@/api/useApi';
import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import type { LatLng } from '@/api/types';
import { useSession } from '@/auth/session';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import { FilterChip } from '@/components/library/FilterChip';
import { LocationPicker } from '@/components/library/LocationPicker';
import { TopBar } from '@/components/library/TopBar';
import { config, type MapId } from '@/config/env';
import { useAddresses } from '@/features/addresses';
import { isValidPhone, normalizePhone } from '@/lib/format';
import { readJson, writeJson } from '@/lib/storage';
import { useNav } from '@/nav/nav';
import { currentPosition, FALLBACK_CENTER } from '@/providers/map/geo';
import type { ScreenProps } from './registry';
import s from './cart/cart.module.css';
import c from './cart/checkout.module.css';
import a from './cart/addaddr.module.css';

const TITLES = ['خانه', 'محل کار', 'سایر'];
const MAPS: { id: MapId; title: string }[] = [
  { id: 'neshan', title: 'نشان' },
  { id: 'balad', title: 'بلد' },
];

/** New delivery address (screen-specs §3 addaddr): map pin + zone check, details, recipient. */
export function AddAddressScreen(_: ScreenProps) {
  const back = useNav((st) => st.back);
  const user = useSession((st) => st.user);
  const [mapId, setMapId] = useState<MapId>(() => readJson<MapId>('dk-map', config.defaultMap));
  const cityId = useLaunch((st) => st.cityId);
  const cities = useApi(() => unwrap(api.GET('/cities')), [], { fullPageErrors: false });
  const city =
    cities.status === 'success' ? (cities.data.find((c) => c.id === cityId) ?? cities.data[0]) : undefined;
  const center = city?.center ?? FALLBACK_CENTER;
  const [picked, setLoc] = useState<LatLng | null>(null);
  // On a real map the customer must choose the point: the city center is nobody's address.
  const loc = picked ?? (config.drawnMap ? center : null);
  const [zone, setZone] = useState<{ at: string; inZone: boolean } | null>(null);
  const [locating, setLocating] = useState(false);
  const [title, setTitle] = useState(TITLES[0]);
  const [fullText, setFullText] = useState('');
  const [plaque, setPlaque] = useState('');
  const [unit, setUnit] = useState('');
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const lat = loc?.lat;
  const lng = loc?.lng;
  const locKey = `${lat},${lng}`;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let alive = true;
    api
      .GET('/geo/zone-check', { params: { query: { lat, lng } } })
      .then(({ data }) => alive && setZone({ at: locKey, inZone: !!data?.inZone }))
      .catch(() => alive && setZone({ at: locKey, inZone: false }));
    return () => {
      alive = false;
    };
  }, [lat, lng, locKey]);

  const zoneKnown = !!loc && zone?.at === locKey;
  const inZone = zoneKnown ? zone.inZone : true;
  const phoneErr = phone && !isValidPhone(phone) ? 'شماره موبایل معتبر نیست' : undefined;
  const canSave =
    zoneKnown &&
    zone.inZone &&
    fullText.trim().length >= 5 &&
    name.trim().length > 1 &&
    isValidPhone(phone) &&
    !busy;

  const pickMap = (id: MapId) => {
    setMapId(id);
    writeJson('dk-map', id);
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
    if (!loc) return;
    setBusy(true);
    setError('');
    const r = await useAddresses.getState().add({
      title,
      fullText: fullText.trim(),
      ...(plaque ? { plaque } : {}),
      ...(unit ? { unit } : {}),
      location: loc,
      recipientName: name.trim(),
      recipientPhone: normalizePhone(phone),
    });
    setBusy(false);
    if (r.ok) back();
    else setError(r.message);
  };

  return (
    <div className={s.pageNoNav}>
      <TopBar title="افزودن آدرس" onBack={() => back()} />
      <div className={s.body}>
        <div role="radiogroup" aria-label="سرویس نقشه" className={a.maps}>
          {MAPS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mapId === m.id}
              className={[a.map, mapId === m.id && a.on].filter(Boolean).join(' ')}
              onClick={() => pickMap(m.id)}
            >
              {m.title}
            </button>
          ))}
        </div>
        <LocationPicker
          value={loc}
          center={center}
          preferred={mapId}
          inZone={inZone}
          locating={locating}
          onChange={setLoc}
          onLocate={() => void locate()}
        />
        <div className={c.block}>
          <div className={a.titles} role="group" aria-label="عنوان آدرس">
            {TITLES.map((t) => (
              <FilterChip key={t} label={t} selected={title === t} onPick={() => setTitle(t)} />
            ))}
          </div>
          <TextField label="آدرس کامل" value={fullText} onChange={setFullText} maxLength={200} />
          <div className={a.row}>
            <TextField label="پلاک" value={plaque} onChange={setPlaque} numeric maxDigits={5} />
            <TextField label="واحد" value={unit} onChange={setUnit} numeric maxDigits={4} />
          </div>
          <TextField label="نام گیرنده" value={name} onChange={setName} autoComplete="name" />
          <TextField
            label="موبایل گیرنده"
            value={phone}
            onChange={setPhone}
            numeric
            maxDigits={11}
            autoComplete="tel"
            error={phoneErr}
          />
        </div>
        {error ? (
          <p className={s.alert} role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className={s.dockNoNav}>
        <Button size="lg" block disabled={!canSave} onClick={() => void save()}>
          ذخیره‌ی آدرس
        </Button>
      </div>
    </div>
  );
}
