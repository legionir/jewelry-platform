/**
 * Network context — infrastructure barrel.
 */

export {
  InMemoryRelationshipRepository,
  InMemoryConsentRepository,
} from './in-memory.repositories.js';
export {
  KyselyRelationshipRepository,
  KyselyConsentRepository,
} from './kysely.repositories.js';
