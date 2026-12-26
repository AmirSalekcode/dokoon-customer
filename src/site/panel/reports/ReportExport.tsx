import { useState } from 'react';
import { Button } from '@/components/base/Button';
import { saveFile } from '@/lib/saveFile';
import { PERIODS, useReports, type Period } from '@/panel/public';
import { toast } from '@/ui/toast';
import { siteRestaurantApi } from '../../auth/session';
import s from './ReportExport.module.css';
import { BRAND } from '@/brand';

/*
 * «خروجی اکسل» of the reports page (KAN-170, D-158): the owner picks a period, the server's report for it is
 * fetched fresh and becomes a four-sheet workbook in the browser (`reportXlsx`, loaded on demand), saved
 * with `saveFile`. Nothing is computed here; a failure is a toast plus a retry button.
 */

const PERIOD_FILE_LABEL: Record<Period, string> = {
  today: 'روزانه (امروز)',
  week: 'هفتگی (این هفته)',
  month: 'ماهانه (این ماه)',
};
const SAVED = 'فایل اکسل گزارش دانلود شد';
const FAILED = 'فایل اکسل ساخته نشد؛ دوباره تلاش کنید';

const jalaliDay = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tehran',
});

/** `dokoon-report-<period>-<Jalali yyyy-mm-dd>.xlsx`, ASCII digits (share sheets keep it intact). */
export function reportFileName(period: Period, now = new Date()): string {
  const part = (t: string) => jalaliDay.formatToParts(now).find((p) => p.type === t)?.value ?? '';
  return `${BRAND.slug}-report-${period}-${part('year')}-${part('month')}-${part('day')}.xlsx`;
}

export function ReportExport() {
  const shown = useReports((st) => st.period);
  // The owner's pick holds while the page shows the same period; a new page period resets it.
  const [pick, setPick] = useState<{ shown: Period; value: Period } | null>(null);
  const period = pick && pick.shown === shown ? pick.value : shown;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await siteRestaurantApi().GET('/r/reports', { params: { query: { period } } });
      if (error !== undefined || !data) throw error ?? new Error('empty report');
      const { reportXlsx } = await import('./reportXlsx');
      await saveFile(reportXlsx(data, period), reportFileName(period), `گزارش فروش ${BRAND.name}`);
      setFailed(false);
      toast(SAVED, 'info');
    } catch {
      setFailed(true);
      toast(FAILED, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={s.box} aria-labelledby="rep-xlsx">
      <h2 id="rep-xlsx" className={s.title}>
        خروجی اکسل برای حسابداری
      </h2>
      <div className={s.row}>
        <label className="visually-hidden" htmlFor="rep-xlsx-period">
          دوره‌ی فایل اکسل
        </label>
        <select
          id="rep-xlsx-period"
          className={s.select}
          value={period}
          disabled={busy}
          onChange={(e) => setPick({ shown, value: e.target.value as Period })}
        >
          {PERIODS.map((p) => (
            <option key={p} value={p}>
              {PERIOD_FILE_LABEL[p]}
            </option>
          ))}
        </select>
        <Button variant="secondary" loading={busy} aria-label="دریافت اکسل گزارش" onClick={() => void run()}>
          دریافت اکسل
        </Button>
        {failed && !busy ? (
          <Button variant="ghost" aria-label="تلاش دوباره برای اکسل" onClick={() => void run()}>
            تلاش دوباره
          </Button>
        ) : null}
      </div>
    </section>
  );
}
