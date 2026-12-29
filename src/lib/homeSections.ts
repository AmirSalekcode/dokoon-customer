/** Heading of a home section: the server's title, or ours for a section it sends without one. */
const TITLES: Record<string, string> = {
  top_rated: 'محبوب‌ترین‌ها',
  nearby: 'نزدیک شما',
  discounted: 'تخفیف‌دارها',
  new: 'تازه‌ها',
};
export const sectionTitle = (sec: { id?: string; title?: string }) =>
  sec.title?.trim() || TITLES[sec.id ?? ''] || 'پیشنهاد امروز';
