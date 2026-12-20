const fmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
/** «۱۴۰۵/۰۹/۲۰» of a Tehran day `YYYY-MM-DD` (Persian digits); '—' for an empty or broken value. */
export function jalaliDayText(day: string): string {
  const t = Date.parse(`${day}T12:00:00Z`);
  return Number.isNaN(t) ? '—' : fmt.format(t);
}
