# Phase 11 Acceptance — Import and Migration Engine

Scope: adapter registry + mapping wizard, duplicate handling
(in-batch duplicates), resumable commit with cursor, reconciliation
report, import routes wiring.

Evidence (working tree, apps/api vitest):
- import.test.ts 17 + import.routes.test.ts 9
  + mapping-resumable.test.ts 9 = 35 pass, exit 0.
- tsc --noEmit exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.

Verified: mapping save/apply with column map, duplicate rows inside one
batch flagged without aborting the batch, commit resumable via cursor
(limit + continue), progress endpoint reflects committed/total,
reconciliation report matches source rows.
