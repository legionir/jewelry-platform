/**
 * Notifications context — infrastructure barrel.
 */

export {
  InMemoryNotificationRepository,
} from './in-memory.repositories.js';
export { FakeNotificationProvider } from './fake-notification-provider.js';
export type { FakeNotificationProviderOptions } from './fake-notification-provider.js';
export {
  normalizeSearchText,
  type SearchDocument,
  type SearchDocumentId,
  type SearchHit,
  type SearchQuery,
  type SearchIndex,
} from './search-index.js';
export { InMemorySearchIndex } from './in-memory-search-index.js';
