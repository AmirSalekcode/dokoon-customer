# Public site — release checklist (D-161)

Owner items. They never block coding; none may stay open at release.

| Item | Status |
|---|---|
| Font licence (Yekan Bakh) | open |
| Payment gateway (D-49) | open |
| Map keys (D-51) | open |
| Final legal text on the server (`/content/terms`, `/content/privacy`) | open |
| Real contacts and social links (`/support/info`) | open |
| eNamad: set `VITE_SITE_ENAMAD_CODE=id:Code` and check that the real seal shows (D-167) | open |
| Install links `VITE_SITE_*` (PWA, APK + SHA-256, Bazaar, Myket) | open |
| Backend cookie session (D-150) | open |
| Staging for K6: set repo secrets `K6_BASE_URL`, `K6_CUSTOMER_PHONE` (comma list), `K6_RESTAURANT_PHONE`, `K6_OTP_CODE` (fixed staging code, those numbers not rate-limited; optional `K6_RESTAURANT_ID`/`K6_FOOD_ID`/`K6_ADDRESS_ID`), run the "k6 site load (staging)" workflow and record p95 / error rate (KAN-176) | open |
| DNS and TLS for the D-153 domains | open |
