# KAN-265 — courier app: only DOKOON deliveries (handover)

- Filter stays server-side (D-208). Tests: `src/courier/mocks/delivery.test.ts` (offers, active order, stream seeds, history, earnings aggregates; urgent call; `/c/faq`), `handlers.test.ts` (contract coverage incl. `/c/faq`).
- `ActiveOrder.urgentCallUntil` + `deliver` response `urgentCallUntil` (contract, schema regenerated). The app reads the server value only: OrderScreen card, the delivery summary (`TripDone.id/urgentCallUntil`) and the support page (open order or just-delivered order). `WHILE_ACTIVE` is now only the restaurant app's stand-in. Mock: open order = 9999 sentinel, deliver = now + `activeOrderGraceMinutes` (override key `dkc-mock-support`).
- `GET /c/faq` in contract + mock (`courierFaq` in `mocks/data.ts`); `src/courier/support/content.ts` deleted. Cash answer states no settlement rule.
- Docs: contract-notes 73, D-227, courier screen-specs (pickup naming note already there; added grace + FAQ source).
- Tests: unit (support.test.tsx grace/null/past, FAQ from server), e2e `delivery.spec.ts` (call after delivery; grace 0). The summary page now has a card after the «بازگشت به سفارش‌ها» button, so e2e clicks it by name (not `.last()`).
- Backend: implement `urgentCallUntil` on `/c/orders/active` + `deliver`, and `/c/faq` (admin-managed).
