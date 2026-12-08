# Phase 6 Acceptance — Gold Ledger, Inventory, Financial Accounting

Scope: metal account + append-only movement journal + fine-gold-equivalent,
warehouse/location/lot/reservation + transfer/issue/return/adjustment/reversal,
double-entry journal + chart of accounts + party subledger + receipt/payment/cheque,
fiscal close + reconciliation + projections + audit workflow,
MoneyField/WeightField/PurityDisplay/PriceBreakdown UI.

Evidence (working tree, apps/api vitest):
- gold-ledger.test.ts 12 + gold-ledger-acceptance.test.ts 10 = 22 pass
- inventory.test.ts 9 pass
- financial-accounting.test.ts 11 + financial-accounting-gap.test.ts 16
  + financial-accounting-acceptance.test.ts 8 = 35 pass
- Total: 6 files / 66 tests, exit 0. tsc --noEmit exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.

Invariants verified: debit == credit per journal, fine-gold-equivalent preserved,
posted entries immutable (append-only), negative inventory blocked,
reversal posts mirror movement, idempotent movement keys.
