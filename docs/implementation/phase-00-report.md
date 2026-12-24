# Phase 0 — Live Branch Governance and Implementation Baseline

Verified on 2026-12-24 against GitHub `legionir/jewelry-platform`. This report supersedes stale branch-state statements in older audit documents; it does not claim the whole execution plan is complete.

## Live repository state

| Ref | SHA | Relationship / action |
|---|---|---|
| Default branch `master` | `7415108f06901550eceb793822d7c08325eb7938` | Confirmed live default. PR #3 ledger/payment safeguards are merged here. |
| `main` | `71270127749c951c83b81a183bcbdb3d6b17f0df` | Kept. Has 3 commits not in `master`; merge-base `6ef93e739f2cdf2105da1a62ab5fcb0b2399436d`. PR #4 is open but dirty and not safe to merge yet. |
| `feat/prod-readiness-phase-1` | `5e9a24814ff7dc25a495e5529424c42048f5408e` | Kept; PR #1 merged and this head is an ancestor of `master`. |
| `feat/prod-readiness-phase-2` | `d12b74701af14a4dbeee7bcff7a72171afcf6545` | Kept; PR #2 merged and this head is an ancestor of `master`. |
| `feat/spec-completion-phase-0-verified` | `c68081ba6f519db935251fd594d8b4db8b6d2722` | PR #3 merged; branch is retained. |

No branch is to be deleted and no force-push is allowed. `main` integration must preserve its history through a reviewed PR. The current candidate PR #4 has 9 merge conflicts and a 265-file diff (+862/−3179), including many deletions under `scratch/`; do not merge until the conflicts and deletions are reviewed. The `feat/spec-completion-phase-0` transfer-troubleshooting ref is also retained and must be checked against `master` before any merge.

## PR #3 — implementation and evidence

PR #3 added migration 049, idempotent gold movements, non-negative balance enforcement, HTTP validation/tests, and fail-closed callback amount validation. It merged using merge commit `7415108f06901550eceb793822d7c08325eb7938` after all 4 jobs succeeded on head `c68081ba6f519db935251fd594d8b4db8b6d2722`; CI run `51474613645` included the PostgreSQL/RLS tests as non-superuser `jip_app`.

Local verification before merge: API 644 passed / 25 PostgreSQL tests skipped because `DATABASE_URL` was unavailable locally; database typecheck and 12 tests passed; lint 0 errors / 42 warnings; line/context/a11y/locale gates passed. The local PostgreSQL skips are not counted as passes; the successful CI PostgreSQL job is the live evidence.

## Open blockers (not simulated)

- Provider-specific signed/server-verified payments and live credentials; amount comparison is implemented, but there is no evidence of live gateway integration or callback-signature validation.
- Shared Redis/queue and multi-instance rate-limit/idempotency state.
- Stitch account/tool access.
- Staging environment for load, SLO, backup/restore and DR drills.
- Observability dashboard/alert delivery infrastructure.
- Repository policy/access settings and any needed external permissions.

These remain open until real dependencies are available and evidence is added. Fake providers, placeholder credentials and local sequential smoke tests do not close them.
