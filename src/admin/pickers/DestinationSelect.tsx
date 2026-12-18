import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import s from './pickers.module.css';

type Destinations = components['schemas']['BannerDestinations'];
export type DestinationKind = 'rest' | 'cat' | 'offers' | 'none';
export interface Destination {
  kind: DestinationKind;
  /** Restaurant or category id for `rest` / `cat`. */
  id?: string;
}

/** Prototype `TGT`: the fixed kinds; the apps build the link from kind + id (no free URL). */
export const DESTINATION_KINDS: Record<DestinationKind, string> = {
  rest: 'صفحه‌ی یک رستوران',
  cat: 'یک دسته‌ی غذا',
  offers: 'فهرست تخفیف‌ها',
  none: 'فقط نمایش (بدون لینک)',
};

/** A destination is complete when a restaurant/category kind also has its id. */
export const isDestinationComplete = (d: Destination) =>
  d.kind === 'rest' || d.kind === 'cat' ? !!d.id : true;

export interface DestinationSelectProps {
  value: Destination;
  onChange: (value: Destination) => void;
  /** Options source; default `GET /admin/banner-destinations` for the current city. */
  load?: () => Promise<Destinations>;
}

async function loadDestinations(cityId: string | null): Promise<Destinations> {
  const me = useAdminSession.getState().me;
  const { data } = await adminApi().GET('/admin/banner-destinations', {
    params: { query: cityQuery(me, cityId) },
  });
  if (!data) throw new Error('no data');
  return data;
}

/**
 * «وقتی مشتری روی بنر می‌زند کجا برود؟» (KAN-214): a kind, then — for a restaurant or a category — which one,
 * from the API. Names render as text.
 */
export function DestinationSelect({ value, onChange, load }: DestinationSelectProps) {
  const id = useId();
  const cityId = useAdminCity((st) => st.cityId);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Destinations | null } | null>(null);
  const key = `${cityId ?? ''}#${attempt}`;
  const loadRef = useRef(load);
  useLayoutEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let live = true;
    (loadRef.current ? loadRef.current() : loadDestinations(cityId)).then(
      (data) => live && setResult({ key, data }),
      () => live && setResult({ key, data: null }),
    );
    return () => {
      live = false;
    };
  }, [key, cityId]);

  const current = result?.key === key ? result : null;
  const list = value.kind === 'rest' ? current?.data?.restaurants : current?.data?.categories;
  const needsId = value.kind === 'rest' || value.kind === 'cat';

  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={`${id}-k`}>
        وقتی مشتری روی بنر می‌زند کجا برود؟
      </label>
      <select
        id={`${id}-k`}
        className={s.sel}
        value={value.kind}
        onChange={(e) => onChange({ kind: e.target.value as DestinationKind })}
      >
        {(Object.keys(DESTINATION_KINDS) as DestinationKind[]).map((k) => (
          <option key={k} value={k}>
            {DESTINATION_KINDS[k]}
          </option>
        ))}
      </select>
      {needsId ? (
        <>
          <label className={s.label} htmlFor={`${id}-v`}>
            {value.kind === 'rest' ? 'کدام رستوران؟' : 'کدام دسته؟'}
          </label>
          {!current ? (
            <p className={s.hint} role="status">
              در حال بارگذاری فهرست…
            </p>
          ) : !current.data ? (
            <p className={s.er} role="alert">
              فهرست بارگذاری نشد.{' '}
              <button type="button" className={s.clear} onClick={() => setAttempt((n) => n + 1)}>
                تلاش دوباره
              </button>
            </p>
          ) : (
            <select
              id={`${id}-v`}
              className={s.sel}
              value={value.id ?? ''}
              onChange={(e) => onChange({ kind: value.kind, id: e.target.value || undefined })}
            >
              <option value="">انتخاب کنید</option>
              {list?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </>
      ) : null}
      <small className={s.hint}>
        نیازی به نوشتن آدرس نیست. فقط مقصد را از فهرست انتخاب کنید؛ برنامه و سایت خودشان لینک درست را
        می‌سازند.
      </small>
    </div>
  );
}
