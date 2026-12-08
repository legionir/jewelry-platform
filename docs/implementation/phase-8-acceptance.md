# Phase 8 Acceptance — B2B Commerce and Wholesaler Application

Scope: RFQ/quotation/purchase order + change request/rejection,
wholesale sales + partial receive/delivery + mismatch/return + reservation,
trade reference + document matching + order notifications,
wholesaler-web pages/dashboards.

Evidence (working tree, apps/api vitest):
- procurement.routes.test.ts 17 + procurement.two-ledger.test.ts 6 = 23 pass
- sales.test.ts 4 + sales.routes.test.ts 2 = 6 pass
- e2e.full.test.ts 1 pass (two-sided B2B + receipt/return + price immutability)
- Total: 4 files / 30 tests, exit 0. tsc --noEmit exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.

Verified: two-sided order with mirror sales, independent ledgers/documents
per side, shared status without internal leakage, partial receipt/return
with remaining-quantity math, price-master changes never mutate prior
documents (totalRial snapshot immutable).
