# Phase 7 Acceptance — Manufacturer Application and Production

Scope: production order + BOM/routing version + planning/capacity board,
work order/operation/job ticket + karigar profiles/rates + material issue/return,
consumption/output/scrap/rework/QC + costing, QC-gated finished-goods receipt,
manufacturer-web pages + permissions + karigar workflow.

Evidence (working tree, apps/api vitest):
- production.routes.test.ts 3 + production.workorders.test.ts 2
  + qc.routes.test.ts 4 = 9 pass, exit 0. tsc --noEmit exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.
- manufacturer-web typecheck exit 0 (P7.4).

Flows verified E2E: order -> release (BOM/routing revision pinned) ->
work order -> job ticket -> material issue/return -> close;
variance blocks close without documented reason (422);
no receipt before accepted QC; rejected QC blocks receipt;
accepted QC receipt posts once (idempotent) and is tenant-isolated.
