/**
 * Parties context — routeهای طرف حساب، مخاطب و سند (Fastify).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} (که error handler سراسری انجام می‌دهد).
 *
 * توجه: از گزینه schema در routeها استفاده نمی‌کنیم چون zod object به‌عنوان
 * JSON Schema معتبر نیست. اعتبارسنجی کامل داخل handler با zod.parse انجام می‌شود.
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { createPartyUseCase } from '../application/create-party.js';
import { getParty } from '../application/get-party.js';
import { listParties } from '../application/list-parties.js';
import { updateParty } from '../application/update-party.js';
import { deactivatePartyUseCase } from '../application/deactivate-party.js';
import { addContact } from '../application/add-contact.js';
import { listContacts } from '../application/list-contacts.js';
import { setPrimaryContactUseCase } from '../application/set-primary-contact.js';
import { uploadDocument } from '../application/upload-document.js';
import { getDocumentUrl } from '../application/get-document-url.js';
import { deleteDocument } from '../application/delete-document.js';
import { listDocuments } from '../application/list-documents.js';
import { PARTY_TYPES } from '../domain/party.js';
import { ALLOWED_MIME_TYPES } from '../domain/document.js';
import type {
  PartyRepository,
  ContactRepository,
  DocumentRepository,
  DocumentStorage,
  Clock,
  IdGenerator,
} from '../application/ports.js';

/** وابستگی‌های routeهای parties. */
export interface PartyRoutesDeps {
  partyRepository: PartyRepository;
  contactRepository: ContactRepository;
  documentRepository: DocumentRepository;
  storage: DocumentStorage;
  clock: Clock;
  idGenerator: IdGenerator;
}

/** schema ایجاد طرف حساب. */
const createPartySchema = z.object({
  organizationId: z.string().min(1),
  type: z.enum(PARTY_TYPES),
  name: z.string().min(2).max(200),
  phone: z.string().max(32).optional(),
  email: z.string().email().optional(),
  nationalId: z.string().regex(/^\d{10}$/).optional(),
  address: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
});

/** schema به‌روزرسانی طرف حساب. */
const updatePartySchema = z.object({
  name: z.string().min(2).max(200).optional(),
  phone: z.string().max(32).nullable().optional(),
  email: z.string().email().nullable().optional(),
  nationalId: z.string().regex(/^\d{10}$/).nullable().optional(),
  address: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

/** schema فهرست طرف‌های حساب. */
const listPartiesQuery = z.object({
  organizationId: z.string().min(1),
  type: z.enum(PARTY_TYPES).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

/** schema ایجاد مخاطب. */
const createContactSchema = z.object({
  label: z.string().min(2).max(100),
  phone: z.string().max(32).optional(),
  email: z.string().email().optional(),
  isPrimary: z.coerce.boolean().optional(),
});

/** schema آپلود سند (base64). */
const uploadDocumentSchema = z.object({
  organizationId: z.string().min(1),
  ownerType: z.enum(['party', 'catalog', 'order', 'organization']),
  ownerId: z.string().min(1),
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  /** محتوای فایل به‌صورت base64. */
  contentBase64: z.string().min(1),
  uploadedBy: z.string().optional(),
  isPrivate: z.coerce.boolean().optional(),
});

/** schema فهرست اسناد. */
const listDocumentsQuery = z.object({
  organizationId: z.string().min(1),
  ownerType: z.enum(['party', 'catalog', 'order', 'organization']).optional(),
  ownerId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

/** schema تولید URL سند. */
const documentUrlQuery = z.object({
  organizationId: z.string().min(1),
  expiresIn: z.coerce.number().int().positive().max(3600).optional(),
});

/** schema پارامترهای مسیر. */
const idParams = z.object({ id: z.string() });
const contactParams = z.object({ id: z.string(), contactId: z.string() });

/** ثبت routeهای parties. */
export function registerPartyRoutes(
  app: FastifyInstance,
  deps: PartyRoutesDeps,
): void {
  // --- طرف‌های حساب ---

  app.post('/parties', async (request, reply) => {
    const body = createPartySchema.parse(request.body);
    const party = await createPartyUseCase(
      {
        partyRepository: deps.partyRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: body.organizationId,
        type: body.type,
        name: body.name,
        phone: body.phone ?? null,
        email: body.email ?? null,
        nationalId: body.nationalId ?? null,
        address: body.address ?? null,
        notes: body.notes ?? null,
      },
    );
    return reply.status(201).send(party);
  });

  app.get('/parties', async (request) => {
    const query = listPartiesQuery.parse(request.query);
    return listParties(
      { partyRepository: deps.partyRepository },
      {
        organizationId: query.organizationId,
        ...(query.type !== undefined && { type: query.type }),
        ...(query.page !== undefined && { page: query.page }),
        ...(query.pageSize !== undefined && { pageSize: query.pageSize }),
      },
    );
  });

  app.get('/parties/:id', async (request) => {
    const params = idParams.parse(request.params);
    return getParty({ partyRepository: deps.partyRepository }, params.id);
  });

  app.patch('/parties/:id', async (request) => {
    const params = idParams.parse(request.params);
    const body = updatePartySchema.parse(request.body);
    return updateParty(
      { partyRepository: deps.partyRepository, clock: deps.clock },
      {
        id: params.id,
        ...(body.name !== undefined && { name: body.name }),
        ...(body.phone !== undefined && { phone: body.phone }),
        ...(body.email !== undefined && { email: body.email }),
        ...(body.nationalId !== undefined && { nationalId: body.nationalId }),
        ...(body.address !== undefined && { address: body.address }),
        ...(body.notes !== undefined && { notes: body.notes }),
      },
    );
  });

  app.post('/parties/:id/deactivate', async (request) => {
    const params = idParams.parse(request.params);
    return deactivatePartyUseCase(
      { partyRepository: deps.partyRepository, clock: deps.clock },
      params.id,
    );
  });

  // --- مخاطبین ---

  app.post('/parties/:id/contacts', async (request, reply) => {
    const params = idParams.parse(request.params);
    const body = createContactSchema.parse(request.body);
    const contact = await addContact(
      {
        partyRepository: deps.partyRepository,
        contactRepository: deps.contactRepository,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        partyId: params.id,
        label: body.label,
        ...(body.phone !== undefined && { phone: body.phone }),
        ...(body.email !== undefined && { email: body.email }),
        ...(body.isPrimary !== undefined && { isPrimary: body.isPrimary }),
      },
    );
    return reply.status(201).send(contact);
  });

  app.get('/parties/:id/contacts', async (request) => {
    const params = idParams.parse(request.params);
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const contacts = await listContacts({ contactRepository: deps.contactRepository }, params.id);
    const page = sliceList(contacts, query);
    return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
  });

  app.put('/parties/:id/contacts/:contactId/primary', async (request) => {
    const params = contactParams.parse(request.params);
    const contacts = await setPrimaryContactUseCase(
      { contactRepository: deps.contactRepository },
      params.id,
      params.contactId,
    );
    return contacts;
  });

  // --- اسناد ---

  app.post('/documents', async (request, reply) => {
    const body = uploadDocumentSchema.parse(request.body);
    const content = Buffer.from(body.contentBase64, 'base64');
    const result = await uploadDocument(
      {
        documentRepository: deps.documentRepository,
        storage: deps.storage,
        idGenerator: deps.idGenerator,
        clock: deps.clock,
      },
      {
        organizationId: body.organizationId,
        ownerType: body.ownerType,
        ownerId: body.ownerId,
        fileName: body.fileName,
        mimeType: body.mimeType,
        content,
        ...(body.uploadedBy !== undefined && { uploadedBy: body.uploadedBy }),
        ...(body.isPrivate !== undefined && { isPrivate: body.isPrivate }),
      },
    );
    return reply.status(201).send(result);
  });

  app.get('/documents', async (request) => {
    const query = listDocumentsQuery.parse(request.query);
    const documents = await listDocuments(
      { documentRepository: deps.documentRepository },
      {
        organizationId: query.organizationId,
        ...(query.ownerType !== undefined && { ownerType: query.ownerType }),
        ...(query.ownerId !== undefined && { ownerId: query.ownerId }),
      },
    );
    const page = sliceList(documents, query);
    return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
  });

  app.get('/documents/:id/url', async (request) => {
    const params = idParams.parse(request.params);
    const query = documentUrlQuery.parse(request.query);
    return getDocumentUrl(
      { documentRepository: deps.documentRepository, storage: deps.storage },
      {
        documentId: params.id,
        organizationId: query.organizationId,
        ...(query.expiresIn !== undefined && { expiresInSeconds: query.expiresIn }),
      },
    );
  });

  app.delete('/documents/:id', async (request, reply) => {
    const params = idParams.parse(request.params);
    const query = z.object({ organizationId: z.string().min(1) }).parse(request.query);
    await deleteDocument(
      { documentRepository: deps.documentRepository, storage: deps.storage },
      { documentId: params.id, organizationId: query.organizationId },
    );
    return reply.status(204).send();
  });
}
