# Phase 0 — Live Branch Governance and Implementation Baseline

Verified on 2026-12-24 against GitHub `legionir/jewelry-platform` and a fresh fetch. This report supersedes stale branch-state statements in older audit documents; it does not claim the whole execution plan is complete.

## Live repository state

| Ref | SHA | Relationship / action |
|---|---|---|
| Default branch `master` | `f033fc2dd185fab4e6c893ac5a139e6b88c7832c` | Confirmed live default; PR #2 is merged here. |
| `main` | `71270127749c951c83b81a183bcbdb3d6b17f0df` | Kept. Has 3 commits not in `master`; merge-base `6ef93e739f2cdf2105da1a62ab5fcb0b2399436d`. Must be integrated via a reviewed PR, preserving its history. |
| `feat/prod-readiness-phase-1` | `5e9a24814ff7dc25a495e5529424c42048f5408e` | Kept; its PR #1 is merged and this head is an ancestor of `master`. |
| `feat/prod-readiness-phase-2` | `d12b74701af14a4dbeee7bcff7a72171afcf6545` | Kept; PR #2 is merged and this head is an ancestor of `master`. |

`master` is 71 commits ahead of `main`; `main` is 3 commits ahead of the merge-base. No branch is to be deleted and no force-push is allowed. `main` integration must be a separate PR to `master`; preserve all main-only commits, review the CI conflict, run gates, and do not overwrite the current master workflow wholesale.

## Work branch and evidence

Implementation work is published on `feat/spec-completion-phase-0-verified`, based on `master`. The branch carries gold-ledger idempotency/non-negative balance enforcement, callback amount verification, migration 049, and unit/route tests. The separate `feat/spec-completion-phase-0` ref was created during transfer troubleshooting; do not merge it until its tree is checked. The verified work is not considered merged or complete until its PR and checks are verified.

Local verification before publication: API typecheck passed; full API unit suite 644 passed / 25 skipped; database package typecheck and 12 tests passed; lint completed with 0 errors and 42 warnings. PostgreSQL integration execution is not available locally because `DATABASE_URL` is absent; the 25 skipped PG tests are not counted as passing. CI PostgreSQL integration remains required.

## Open blockers (not simulated)

- Provider-specific signed/server-verified payments and live credentials; the amount check is implemented, but this is not proof of a live provider integration or callback-signature validation.
- Shared Redis/queue and multi-instance rate-limit/idempotency state.
- Stitch account/tool access.
- Staging environment for load, SLO, backup/restore and DR drills.
- Observability dashboard/alert delivery infrastructure.
- Repository policy/access settings and any needed external permissions.

These items remain open until their real dependency is available and evidence is added. Fake providers and local sequential smoke tests do not close them.
