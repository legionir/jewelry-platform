/**
 * Parties context — domain barrel.
 */

export type {
  Party,
  PartyType,
  CreatePartyInput,
  createParty,
  deactivateParty,
  activateParty,
  isPartyType,
  validateNationalId,
} from './party.js';
export { PARTY_TYPES } from './party.js';
export {
  createParty as createPartyEntity,
  deactivateParty as deactivatePartyEntity,
  activateParty as activatePartyEntity,
} from './party.js';

export type {
  Contact,
  CreateContactInput,
  createContact,
  setPrimaryContact,
} from './contact.js';
export {
  createContact as createContactEntity,
  setPrimaryContact as setPrimaryContactEntity,
} from './contact.js';

export type {
  Document,
  DocumentOwnerType,
  AllowedMimeType,
  CreateDocumentInput,
  createDocument,
} from './document.js';
export {
  DOCUMENT_OWNER_TYPES,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  createDocument as createDocumentEntity,
  sanitizeFileName,
  buildStorageKey,
  isAllowedMimeType,
  isDocumentOwnerType,
} from './document.js';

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
} from './errors.js';
