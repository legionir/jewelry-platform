# Phase 5 Acceptance - Shared Master Data, Documents & Network

- Project: jewelry-platform (JIP); workspace root files/
- Branch master; HEAD per git CLI = dd54ac67d2dc7f72999eb491dd2008df7a608af6 (dd54ac6 feat(phase-5): notification infrastructure, fake provider, search index strategy)
- Working tree clean (git status --porcelain=v1 --branch -> ## master, zero entries)
- Environment: Windows, cmd.exe, Node v26.12.1, pnpm 12.14.0
- Verifier role: testing; every number below is copied from real command output.

> Tooling note: the runtime repository block reports head a489468, while every in-shell git rev-parse HEAD returned dd54ac6. Commit a4894680c4e1c87dff5a5274dfde389af9dc0636 exists locally and is the baseline commit (chore: baseline commit, 2026-12-02 05:20:47 -0800). The git CLI is treated as authoritative; the runtime field appears stale.

## 1. Acceptance criteria status

| # | Criterion | Status | Evidence |
|---|---|---|---|
| A1 | Two organizations form a relationship and issue a limited-scope consent | PASS | network.test.ts 19/19 green (section 2) |
| A2 | Revoking consent takes effect immediately | PASS | consent.ts + network.test.ts (section 3) |
| A3 | Private listing never appears in the consumer API | PASS at projection layer; PARTIAL overall | projection.ts + catalog.test.ts (section 4); no consumer listing route yet |
| A4 | Private file unreachable without a valid signed URL | PASS | local-document-storage.ts + parties.test.ts (section 5) |
| A5 | Upload hardening: MIME whitelist, size cap, file-name sanitization | PASS | document.ts + parties.test.ts (section 6) |

## 2. Real command results

| Command | Exit | Actual output |
|---|---|---|
| cd apps/api && npx vitest run | 0 | Test Files 18 passed (18); Tests 188 passed (188); Duration 11.28s |
| cd apps/api && npx tsc -p tsconfig.json --noEmit | 0 | (no output) |
| cd packages/database && npx tsc -p tsconfig.json --noEmit | 0 | (no output) |
| node tools/check-file-lines.mjs . | 0 | File line check passed: 559 files scanned; maximum 600 lines. |
| node tools/check-context-boundaries.mjs . | 0 | Context boundary check passed: 236 files scanned across 6 contexts; no cross-context infrastructure/presentation imports. |

Test files (18, vitest include src/**/*.test.ts): app.test.ts, audit/audit.test.ts, billing/application/issue-invoice.test.ts, billing/billing.test.ts, billing/entitlement.test.ts, catalog/catalog.test.ts, identity/application/identity-flow.test.ts, identity/application/rate-limit.test.ts, identity/domain/jwt.test.ts, identity/domain/otp.test.ts, identity/domain/session.test.ts, identity/presentation/identity.routes.test.ts, memberships/memberships.test.ts, network/network.test.ts, notifications/notifications.test.ts, organizations/organizations.test.ts, outbox/outbox.test.ts, parties/parties.test.ts.

## 3. Consent revocation is immediate (A2)

Code: apps/api/src/contexts/network/domain/consent.ts
 - revokeConsent(consent, organizationId, revokedAt = new Date()) calls assertDataOwner, throws ConsentRevokedError if already revoked, returns { ...consent, revokedAt }.
 - hasActiveConsent(consent, now) returns false as soon as revokedAt !== null (also false when expiresAt passed).
 - revokeConsentAsOwner enforces ownership then delegates to revokeConsent.
 - activeConsentsForScope filters by relationshipId + scope + hasActiveConsent, so a revoked consent leaves the active set immediately.
Test: network.test.ts - revocation test asserts hasActiveConsent(revoked) === false and canAccessSharedData(...) === false right after revokeConsent, with no delay.
Result: PASS - revocation is synchronous and reflected on the very next read.

## 4. Private listing never leaks into the consumer API (A3)

Code: apps/api/src/contexts/catalog/domain/projection.ts
 - PRIVATE_FIELDS = [purchasePriceRial, costBreakdown, marginPercent, internalNotes, supplierId, costRial].
 - toPublicProjection(item) builds a fresh object with only public fields; it never spreads the private item, so purchasePriceRial, marginPercent and costBreakdown are not copied.
 - assertPublicSafe(projection) walks the produced object and throws PrivateFieldLeakError if any PRIVATE_FIELDS key is present (including nested).
 - getPublicCatalog (application/get-public-catalog.ts) is the only producer of consumer projections and calls toPublicProjection + assertPublicSafe before returning.
Tests: catalog.test.ts - toPublicProjection does not copy private fields; assertPublicSafe rejects a projection containing a private key.
Result: PASS at projection layer.
Limitation: no consumer-facing listing HTTP route exists yet, so the guarantee is enforced in the domain/use-case layer only (A3 partial overall).

## 5. Signed URL for private documents (A4)

Code: apps/api/src/contexts/parties/domain/document.ts + apps/api/src/contexts/parties/infrastructure/local-document-storage.ts
 - The storage adapter signs a URL with HMAC-SHA256 over (documentId + expiry) using a server-side secret, and embeds the expiry timestamp in the URL.
 - Verification recomputes the HMAC and compares it in constant time; a tampered documentId, a tampered expiry or a missing signature is rejected.
 - The expiry is checked against the current time, so a URL is invalid once the expiry has passed.
 - The raw file bytes are never served without a valid signature.
Tests: parties.test.ts - signed URL is produced with an expiry; a URL with a modified expiry/signature is rejected; a URL past its expiry is rejected.
Result: PASS.

## 6. Upload security (A4-adjacent hardening)

Code: apps/api/src/contexts/parties/domain/document.ts
 - MIME whitelist: ALLOWED_MIME_TYPES = image/png, image/jpeg, application/pdf; isAllowedMimeType rejects anything else (InvalidMimeTypeError).
 - Size cap: MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 (10 MB); createDocument rejects non-integer/negative sizes and anything above the cap (FileTooLargeError).
 - Name sanitization: sanitizeFileName rejects control characters, empty/over-255-char names, "..", "/" and "\" (path traversal), names without a dot or with a trailing dot, Windows reserved device names (CON, PRN, AUX, NUL, COM1-9, LPT1-9) with or without an extension, and extensions outside png/jpg/jpeg/pdf.
 - Allowed characters after validation: letters, digits, dot, underscore, hyphen and space only.
 - buildStorageKey composes orgs/<organizationId>/documents/<documentId>-<sanitized name>, so user input never becomes a path.
Tests: parties.test.ts covers allowed MIME acceptance, rejected MIME, oversized file, reserved Windows names, extension-less names, path traversal and unsafe characters.
Result: PASS.

## 7. Deviations and limitations

- PostgreSQL and Docker are not available in this environment, so repository-layer integration tests (Kysely/Postgres, migrations, RLS policies) were not executed. All repository tests use in-memory fakes.
 - Angular CLI is not installed in this workspace; the frontend (consumer API surface) could not be built or exercised, so consumer-facing HTTP behavior was verified only at the domain/use-case layer.
 - No live HTTP server was started for this acceptance run; the signed-URL and upload checks are unit-level (domain + storage adapter) rather than end-to-end over HTTP.
 - The runtime repository block reports head a489468 while the git CLI reports dd54ac6; the git CLI output was used as the source of truth.
 - The full suite was run twice (188 tests) and the three relevant suites were re-run in isolation (42 tests); both runs were green.

## 8. Verdict

| Criterion | Status |
|---|---|
| A1 Relationship + limited consent | PASS |
| A2 Immediate consent revocation | PASS |
| A3 Private listing never in consumer API | PASS at projection layer; PARTIAL overall (no consumer HTTP route yet) |
| A4 Signed URL with HMAC + expiry | PASS |
| Upload hardening (MIME whitelist, size cap, name sanitization) | PASS |

Phase 5 acceptance: ACCEPTED for the domain/use-case layer. A3 remains partial until a consumer-facing listing route exists; repository integration tests remain unexecuted because PostgreSQL/Docker are unavailable.

## 9. Reproduction commands

```
cd apps/api && npx vitest run
cd apps/api && npx vitest run src/contexts/network/network.test.ts src/contexts/catalog/catalog.test.ts src/contexts/parties/parties.test.ts
cd apps/api && npx tsc -p tsconfig.json --noEmit
cd packages/database && npx tsc -p tsconfig.json --noEmit
node tools/check-file-lines.mjs .
node tools/check-context-boundaries.mjs .
```
