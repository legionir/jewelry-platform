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

## Addendum — 2026-12-24, ledger safety implementation

The earlier evidence above predated the real `idempotency_key` implementation and must not be read as proof of database enforcement. On `feat/spec-completion-phase-0-verified`:

- `MetalMovement` carries a nullable idempotency key. The POST movement API now requires a matching `Idempotency-Key` header/body key; replay with an identical request returns the original movement, while reuse with a different payload returns `IDEMPOTENCY_KEY_CONFLICT`.
- In-memory and Kysely repositories lock the account, enforce append idempotency and reject a negative balance. Migration `049_gold_ledger_safety` adds the nullable key, a tenant/account-scoped unique index, and a DB trigger enforcing non-negative balances (including direct inserts).
- Acceptance and HTTP route tests cover identical replay, conflicting payloads, missing/mismatched keys, and overdraw. Full local API unit suite: 644 passed / 25 PostgreSQL tests skipped. API typecheck and database typecheck/tests passed.
- PostgreSQL behavior of migration 049 has not yet been run locally; CI's non-superuser/RLS job is the authoritative pending verification. The amounts fail-closed validation has unit coverage, but provider signature/live integration remain open blockers.
