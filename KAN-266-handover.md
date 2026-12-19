# KAN-266 — restaurant finance (handover)

- `src/panel/reports/finance.ts`: pure formatting of `OrderFinance` (order detail block) and `DebtBalance` (banner, offsets); signs only, no money math. Tests: `finance.test.ts` renders every row of `contract/finance-examples.json`.
- Order detail: `OrderDetail` shows the block (`data-testid="order-finance"`) when the order carries `finance` (mock: history orders f1..f8; active mock orders have none).
- Settlements: `present.ts` rows and `export.ts` (all-settlements Excel + one statement) have the new columns; rows add up (test in `export.test.ts`). Negative net = debt (`netKind`).
- Debt: `useReports.debt`, `loadDebt`, `applyDebt`; `debt.updated` is handled in `realtime/live.ts`. `DebtCard` (reports tab, both phone and tablet/site `/panel`) shows balance, 80% warning, cap banner, offsets and «پرداخت بدهی».
- Payment: `reports/debtPay.ts` (`redirectGateway`, return parser `?debtPay=ok|fail|cancel`). Backend: please make the debt payment's return URL carry that param (proposal, D-226). Capacitor deep-link return is not wired yet.
- Known baseline failure (not from this task): `src/panel/support/support.test.tsx` «from the open order…» (tab «جدید ۲»).
