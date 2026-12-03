/**
 * Parties context — public API (barrel).
 *
 * سایر contextها فقط می‌توانند از این فایل import کنند، نه از
 * parties/domain، parties/application، parties/infrastructure یا parties/presentation.
 */

export const PARTIES_CONTEXT = 'parties';

export type {
  Party,
  PartyType,
  CreatePartyInput,
  Contact,
  CreateContactInput,
  Document,
  DocumentOwnerType,
  AllowedMimeType,
  CreateDocumentInput,
} from './domain/index.js';
export {
  PARTY_TYPES,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  createPartyEntity as createParty,
  deactivatePartyEntity as deactivateParty,
  activatePartyEntity as activateParty,
  createContactEntity as createContact,
  setPrimaryContactEntity as setPrimaryContact,
  createDocumentEntity as createDocument,
  sanitizeFileName,
  buildStorageKey,
} from './domain/index.js';
export type {
  PartyRepository,
  ContactRepository,
  DocumentRepository,
  DocumentStorage,
  Clock,
  IdGenerator,
} from './application/ports.js';
export {
  systemClock,
  uuidGenerator,
} from './application/ports.js';
export {
  createPartyUseCase,
  getParty,
  listParties,
  updateParty,
  deactivatePartyUseCase,
  addContact,
  listContacts,
  setPrimaryContactUseCase,
  uploadDocument,
  getDocumentUrl,
  deleteDocument,
  listDocuments,
} from './application/index.js';
export {
  registerPartyRoutes,
  type PartyRoutesDeps,
} from './presentation/party.routes.js';
export {
  PartyError,
  PartyNotFoundError,
  InvalidPartyTypeError,
  ContactNotFoundError,
  DocumentNotFoundError,
  InvalidMimeTypeError,
  FileTooLargeError,
  InvalidFileNameError,
  DocumentAccessDeniedError,
  InvalidSignatureError,
} from './domain/errors.js';
