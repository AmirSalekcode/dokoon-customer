import { useEffect, useId, useState } from 'react';
import type { components } from '../api/schema';
import { pickCity, useAdminCity } from '../auth/access';
import { adminApi } from '../auth/session';
import s from './CityPicker.module.css';

type City = components['schemas']['AdminCity'];

/** Super admin only: the city every scoped list shows, or «همه‌ی شهرها» (prototype header city menu). */
export function CityPicker() {
  const id = useId();
  const cityId = useAdminCity((st) => st.cityId);
  const [cities, setCities] = useState<City[]>([]);
  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/cities')
      .then(({ data }) => {
        if (live && data) setCities(data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return (
    <label className={s.w} htmlFor={id}>
      <span>شهر</span>
      <select
        id={id}
        className={s.sel}
        value={cityId ?? ''}
        onChange={(e) => pickCity(e.target.value || null)}
      >
        <option value="">همه‌ی شهرها</option>
        {cities.map((c) => (
          <option key={c.id} value={c.id}>
            {c.active ? c.name : `${c.name} (به‌زودی)`}
          </option>
        ))}
      </select>
    </label>
  );
}
