import { http, HttpResponse } from 'msw';
import type { components } from '../api/schema';
import type { AdminsDeps } from './admins';

/** Public texts, food reviews and manual refunds (D-262, mock builds and tests only). */
type S = components['schemas'];
const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const seed = () => ({
  pages: {
    about: { title: 'درباره‌ی ما', body: 'سفارش غذا از رستوران‌های شهر.', published: true },
    terms: { title: 'قوانین و مقررات', body: 'متن قوانین.', published: true },
  } as Partial<Record<string, S['AdminContentPage']>>,
  faqs: [{ question: 'چطور سفارش بدهم؟', answer: 'رستوران را انتخاب کنید.' }] as S['AdminFaqItem'][],
  reviews: [
    { id: 'rv1', restaurantId: 'r1', rating: 2, text: 'غذا سرد بود', submittedAt: at(3), status: 'pending' },
    { id: 'rv2', restaurantId: 'r1', rating: 5, text: 'عالی بود', submittedAt: at(30), status: 'approved' },
  ] as S['ReviewQueueItem'][],
  moderation: { autoApproveDeliveredOrders: true, bannedWords: ['تبلیغ'] } as S['ReviewModeration'],
  refunds: [
    {
      id: 'rf1',
      orderId: 'o1',
      amount: 185_000,
      reason: 'لغو سفارش',
      status: 'manual_required',
      createdAt: at(5),
    },
  ] as S['RefundQueueItem'][],
});
let db = seed();
export const resetContentMock = () => void (db = seed());

type Deps = Omit<AdminsDeps, 'cities'>;
export function makeContentHandlers({ signedIn, problem, checkConfirm, logAudit }: Deps) {
  const p = (path: string) => `*/v1/admin${path}`;
  const denied = (superOnly = false) => {
    const me = signedIn();
    if (!me) return problem(401, 'UNAUTHORIZED', 'وارد شوید.');
    return superOnly && me.role !== 'super'
      ? problem(403, 'FORBIDDEN_ROLE', 'این بخش فقط برای سوپر ادمین است.')
      : null;
  };
  const missing = () => problem(404, 'NOT_FOUND', 'پیدا نشد.');
  return [
    http.put(p('/content/pages/partner-terms'), async ({ request }) => {
      const no = denied(true);
      if (no) return no;
      const b = (await request.json()) as { title: string; body: string; reason: string; password: string };
      const bad = checkConfirm(b);
      if (bad) return bad;
      const terms = { id: 'partner-terms', name: b.title };
      logAudit(signedIn()!, 'partner_terms_published', terms, null, b.title, b.reason);
      db.pages['partner-terms'] = { title: b.title, body: b.body, published: true };
      return HttpResponse.json({ title: b.title, body: b.body, version: 'v2' });
    }),
    http.get(p('/content/pages/:slug'), ({ params }) => {
      const page = db.pages[String(params.slug)];
      return denied(true) ?? (page ? HttpResponse.json(page) : missing());
    }),
    http.put(p('/content/pages/:slug'), async ({ params, request }) => {
      const no = denied(true);
      if (no) return no;
      const page = (await request.json()) as S['AdminContentPage'];
      db.pages[String(params.slug)] = page;
      return HttpResponse.json(page);
    }),
    http.get(p('/content/faqs'), () => denied(true) ?? HttpResponse.json({ items: db.faqs })),
    http.put(p('/content/faqs'), async ({ request }) => {
      const no = denied(true);
      if (no) return no;
      db.faqs = ((await request.json()) as S['AdminFaqList']).items;
      return HttpResponse.json({ items: db.faqs });
    }),
    http.get(p('/reviews'), ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      const items = db.reviews.filter((r) => !status || r.status === status);
      return denied() ?? HttpResponse.json({ items, nextCursor: null });
    }),
    http.post(p('/reviews/:id/decision'), async ({ params, request }) => {
      const no = denied();
      if (no) return no;
      const r = db.reviews.find((x) => x.id === params.id);
      if (!r) return missing();
      const { decision } = (await request.json()) as S['FoodReviewDecision'];
      r.status = ({ approve: 'approved', reject: 'rejected', remove: 'removed' } as const)[decision];
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(p('/settings/review-moderation'), () => denied(true) ?? HttpResponse.json(db.moderation)),
    http.put(p('/settings/review-moderation'), async ({ request }) => {
      const no = denied(true);
      if (no) return no;
      db.moderation = (await request.json()) as S['ReviewModeration'];
      return HttpResponse.json(db.moderation);
    }),
    http.get(p('/payments/refunds'), ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      const items = db.refunds.filter((r) => !status || r.status === status);
      return denied() ?? HttpResponse.json({ items, nextCursor: null });
    }),
    http.post(p('/payments/refunds/:id/complete'), ({ params }) => {
      const no = denied();
      if (no) return no;
      const r = db.refunds.find((x) => x.id === params.id);
      if (!r) return missing();
      if (r.status === 'succeeded' || r.status === 'failed')
        return problem(409, 'REFUND_STATE_CONFLICT', 'وضعیت این بازپرداخت تغییر کرده است.');
      r.status = 'succeeded';
      return HttpResponse.json(r);
    }),
  ];
}
