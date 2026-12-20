import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/base/Button';
import { Badge } from '@/components/library/Badge';
import { ErrorState } from '@/components/library/ErrorState';
import { LoadingState } from '@/components/library/LoadingState';
import { tehranIsoDay } from '@/lib/jalali';
import { toast } from '@/ui/toast';
import type { components } from '../api/schema';
import { cityQuery, useAdminCity } from '../auth/access';
import { adminApi, useAdminSession } from '../auth/session';
import s from '../restaurants/restaurants.module.css';
import { DESTINATION_KINDS } from '../pickers/DestinationSelect';
import { safeImageUrl } from '../pickers/safeImageUrl';
import { BANNER_STATUS, bannerStatus } from '../validation/banner';
import { BannerFormDialog, type BannerFormValues } from './BannerFormDialog';
import { jalaliDayText } from './dayText';
import m from './marketing.module.css';

type Banner = components['schemas']['Banner'];
type City = components['schemas']['AdminCity'];

const KIND = { MAIN: 'بنر اصلی', PROMO: 'بنر تبلیغی' } as const;

/** What the banner does when tapped, from its kind + the name the server resolved (never a URL). */
export function destinationText(b: Banner['destination']): string {
  if (b.kind === 'rest') return `رستوران ${b.name ?? ''}`.trim();
  if (b.kind === 'cat') return `دسته‌ی ${b.name ?? ''}`.trim();
  return DESTINATION_KINDS[b.kind];
}

/**
 * «بنرها» (KAN-232): list with the status derived from the dates, create / edit with the shared pickers, and
 * an on/off switch. A city admin only gets its own city's banners (server); the panel mirrors that.
 */
export default function BannersPage({
  today: todayProp,
  readSize,
}: {
  today?: string;
  readSize?: (file: Blob) => Promise<{ width: number; height: number }>;
}) {
  const [today] = useState(() => todayProp ?? tehranIsoDay(Date.now()));
  const me = useAdminSession((st) => st.me);
  const cityId = useAdminCity((st) => st.cityId);
  const [items, setItems] = useState<Banner[] | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<{ banner: Banner | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/banners', { params: { query: cityQuery(me, cityId) } })
      .then(
        ({ data }) => {
          if (!live) return;
          setFailed(!data);
          if (data) setItems(data.items);
        },
        () => live && setFailed(true),
      );
    return () => {
      live = false;
    };
  }, [attempt, me, cityId]);
  useEffect(() => {
    let live = true;
    adminApi()
      .GET('/admin/cities')
      .then(
        ({ data }) => live && data && setCities(data),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, []);

  if (failed) return <ErrorState onRetry={reload} />;
  if (!items) return <LoadingState variant="list" rows={3} />;

  async function save(v: BannerFormValues) {
    const editing = form?.banner ?? null;
    setSaving(true);
    setFailure('');
    try {
      let imageId: string | undefined;
      if (v.file) {
        const body = new FormData();
        body.append('file', v.file, `upload.${v.file.type.split('/')[1] ?? 'jpg'}`);
        const up = await adminApi().POST('/admin/uploads/banner-image', {
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
          body: { file: '' },
          bodySerializer: () => body,
        });
        if (!up.data) throw new Error('upload');
        imageId = up.data.imageId;
      }
      const input = {
        title: v.title,
        kind: v.kind,
        cityId: v.cityId,
        startDay: v.startDay,
        endDay: v.endDay,
        destination: { kind: v.destination.kind, ...(v.destination.id ? { id: v.destination.id } : {}) },
        ...(imageId ? { imageId } : {}),
      };
      const r = editing
        ? await adminApi().PUT('/admin/banners/{id}', {
            params: { path: { id: editing.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
            body: input,
          })
        : await adminApi().POST('/admin/banners', {
            params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
            body: input,
          });
      if (!r.data) throw new Error('save');
      setForm(null);
      toast(editing ? 'بنر ویرایش شد.' : 'بنر ساخته شد.', 'success');
      reload();
    } catch {
      setFailure('ذخیره نشد؛ عکس و اطلاعات را بررسی کنید و دوباره تلاش کنید.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(b: Banner) {
    setBusy(b.id);
    try {
      const r = await adminApi().POST('/admin/banners/{id}/status', {
        params: { path: { id: b.id }, header: { 'Idempotency-Key': crypto.randomUUID() } },
        body: { enabled: !b.enabled },
      });
      if (!r.data) throw new Error('status');
      toast(b.enabled ? 'بنر غیرفعال شد.' : 'بنر فعال شد.', 'success');
    } catch {
      toast('وضعیت بنر عوض نشد؛ دوباره تلاش کنید.', 'error');
    } finally {
      setBusy(null);
      reload();
    }
  }

  const formCities = me?.role === 'city' && me.city ? [me.city] : cities;
  return (
    <section className={s.page}>
      <div className={m.row}>
        <p className={s.sub}>عکس بنر، شهر، بازه‌ی نمایش و مقصد. وضعیت از روی تاریخ‌ها محاسبه می‌شود.</p>
        <Button
          onClick={() => {
            setFailure('');
            setForm({ banner: null });
          }}
        >
          بنر جدید
        </Button>
      </div>
      {items.length === 0 ? (
        <p className={m.empty}>هنوز بنری ساخته نشده است.</p>
      ) : (
        <div className={m.scroll}>
          <table className={m.table} aria-label="بنرها">
            <thead>
              <tr>
                <th>عکس</th>
                <th>عنوان</th>
                <th>نوع</th>
                {me?.role === 'super' ? <th>شهر</th> : null}
                <th>مقصد وقتی لمس شود</th>
                <th>از</th>
                <th>تا</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => {
                const st = bannerStatus(b, today);
                const img = safeImageUrl(b.imageUrl);
                return (
                  <tr key={b.id}>
                    <td>{img ? <img className={m.thumb} src={img} alt={`عکس ${b.title}`} /> : null}</td>
                    <td>
                      <strong>{b.title}</strong>
                    </td>
                    <td>{KIND[b.kind]}</td>
                    {me?.role === 'super' ? <td>{b.cityName}</td> : null}
                    <td>{destinationText(b.destination)}</td>
                    <td>{jalaliDayText(b.startDay)}</td>
                    <td>{jalaliDayText(b.endDay)}</td>
                    <td>
                      <Badge text={BANNER_STATUS[st].text} tone={BANNER_STATUS[st].tone} />
                    </td>
                    <td>
                      {st === 'ended' ? null : (
                        <div className={m.actions}>
                          <Button
                            variant="ghost"
                            aria-label={`ویرایش ${b.title}`}
                            onClick={() => {
                              setFailure('');
                              setForm({ banner: b });
                            }}
                          >
                            ویرایش
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`${b.enabled ? 'غیرفعال کردن' : 'فعال کردن'} ${b.title}`}
                            loading={busy === b.id}
                            onClick={() => void toggle(b)}
                          >
                            {b.enabled ? 'غیرفعال' : 'فعال'}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {form ? (
        <BannerFormDialog
          key={form.banner?.id ?? 'new'}
          banner={form.banner}
          cities={formCities}
          today={today}
          readSize={readSize}
          saving={saving}
          failure={failure}
          onSubmit={(v) => void save(v)}
          onClose={() => setForm(null)}
        />
      ) : null}
    </section>
  );
}
