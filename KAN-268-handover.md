# KAN-268 — support on the customer site (handover)

Routes (`src/site/router/routes.ts`): `support` (public, prerendered, unchanged for guests), `newticket` `/support/new` (customer, `?order=<id>`), `ticket` `/support/tickets/:id` (customer). `report` `/orders/:id/report` stays in the table only as a redirect to `/support/new?order=<id>` (`pages/support/ReportRedirect.tsx`). `docker/nginx.site.conf` lists the two new patterns; notification target `ticket` is allowed (`lib/notificationTarget.ts`).

Pages: `static/SupportPage.tsx` (order card → FAQ → my tickets + new ticket → phone/hours card → server contacts/socials), `support/NewTicketPage.tsx`, `support/TicketPage.tsx`; site client `lib/supportApi.ts` (photo upload purpose=ticket, Idempotency-Key per attempt; 401 → `/login?after=`). Shared components come from `src/components/library` (KAN-267); no phone/hours/limits in site code.

Entry points: menu/footer/account already link `support`; the order page has «مشکل این سفارش» (→ ticket with the order id) and «پشتیبانی سفارش» (→ `/support?order=<id>`). A guest's «ثبت تیکت جدید» goes to `/login?after=/support/new` and returns.

Removed: `ReportPage.tsx`, `SupportMessage.tsx`, `validation/support.ts` (+ tests). The site no longer calls `POST /support/messages`; the customer app's `rateapp` still does, so the deprecated endpoint stays in the contract until that moves (not done here). `POST /orders/{id}/report` is no longer used by the site.

Open / for deploy: ticket photo URLs are short-lived signed URLs; their host must be in `SITE_IMG_HOSTS` (CSP `img-src`) at deploy time like other images. Mock e2e checks CSP with uploads on `/support/new` and `/support/tickets/*`.
