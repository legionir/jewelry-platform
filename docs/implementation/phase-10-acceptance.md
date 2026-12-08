# Phase 10 Acceptance — Consumer Discovery and Public Catalogue

Scope: seller publish/search, inquiry lifecycle with SLA flag,
favorites isolated by consumer key, moderation, index SLA/removal,
public/private catalog projection, consumer-web pages
(catalog/catalog-detail/sellers/seller-detail/inquiry/favorites)
with guest-key session.

Evidence (working tree):
- discovery.test.ts 6 + discovery.routes.test.ts 4 = 10 pass
- catalog.test.ts 9 pass (incl. immediate consent-revoke equivalent:
  private fields never leak into public projection)
- consumer-web typecheck exit 0. apps/api tsc exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.

Verified: publish -> public search, inquiry -> answer within SLA,
cross-seller answer forbidden (404), favorites isolated per consumer key,
private listings never served by consumer endpoints.
