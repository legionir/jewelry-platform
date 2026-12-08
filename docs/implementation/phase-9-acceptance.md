# Phase 9 Acceptance — Keifi and Retailer Applications

Scope: keifi trade domain + POS retail sales + refund/exchange +
repair/custom orders, retailer-web pages (pos/refunds/repairs/
custom-orders/purchases/catalog/finance) with role guards,
independent retailer/keifi apps.

Evidence (working tree):
- keifi.test.ts 20 + keifi.routes.test.ts 9 = 29 pass, exit 0.
- apps/api tsc --noEmit exit 0; retailer-web typecheck exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.

Verified: trade-template lifecycle incl. duplicate-code 409,
POS transaction flow via /api/v1/keifi routes with tenant headers,
cross-tenant isolation on reads.
