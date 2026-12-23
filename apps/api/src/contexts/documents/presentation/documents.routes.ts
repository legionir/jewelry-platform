/** Documents routes. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sliceList } from '../../../common-api/pagination.js';
import { DocumentsError } from '../domain/errors.js';
import type { Clock, FileRepository, FileStorage, IdGenerator, TemplateRepository, VersionRepository } from '../application/ports.js';
import { addTemplateVersionUseCase, createTemplateUseCase, getFileUrlUseCase, listFilesUseCase, uploadFileUseCase } from '../application/documents.js';
import { addVersionSchema, createTemplateSchema, fileUrlQuerySchema, listFilesQuerySchema, uploadFileSchema, versionsQuerySchema } from './documents.schemas.js';

export interface DocumentsRoutesDeps {
  templates: TemplateRepository;
  versions: VersionRepository;
  files: FileRepository;
  storage: FileStorage;
  clock: Clock;
  idGenerator: IdGenerator;
}

function orgOf(request: { headers: Record<string, unknown> }): string {
  const h = request.headers['x-organization-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new DocumentsError('TENANT_REQUIRED', 'هدر x-organization-id الزامی است.', 400);
  }
  return h;
}

export function registerDocumentsRoutes(app: FastifyInstance, deps: DocumentsRoutesDeps): void {
  app.post('/documents/templates', async (request, reply) => {
    const body = createTemplateSchema.parse(request.body);
    const template = await createTemplateUseCase(deps, {
      organizationId: orgOf(request), code: body.code, name: body.name,
    });
    reply.code(201);
    return { data: template };
  });

  app.get('/documents/templates', async (request) => {
    const q = z
      .object({
        limit: z.coerce.number().int().min(1).max(500).optional(),
        offset: z.coerce.number().int().min(0).optional(),
      })
      .parse(request.query);
    const items = await deps.templates.list(orgOf(request));
    const page = sliceList(items, q);
    return { data: page.items, total: page.total, limit: page.limit, offset: page.offset, hasMore: page.hasMore };
  });

  app.post('/documents/templates/:id/versions', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = addVersionSchema.parse(request.body);
    const version = await addTemplateVersionUseCase(deps, {
      organizationId: orgOf(request), templateId: id, schema: body.schema,
      effectiveFrom: new Date(body.effectiveFrom),
      effectiveTo: body.effectiveTo == null ? null : new Date(body.effectiveTo),
    });
    reply.code(201);
    return { data: version };
  });

  app.get('/documents/templates/:id/versions', async (request) => {
    const { id } = request.params as { id: string };
    const q = versionsQuerySchema.parse(request.query);
    const items = await deps.versions.listByTemplate(orgOf(request), id);
    if (q.at !== undefined) {
      const active = await deps.versions.activeAt(orgOf(request), id, new Date(q.at));
      return { data: items, total: items.length, activeAt: active };
    }
    return { data: items, total: items.length };
  });

  app.post('/documents/files', async (request, reply) => {
    const body = uploadFileSchema.parse(request.body);
    const content = Buffer.from(body.contentBase64, 'base64');
    if (content.byteLength === 0) {
      throw new DocumentsError('EMPTY_FILE', 'محتوای فایل خالی است.', 422);
    }
    const result = await uploadFileUseCase(deps, {
      organizationId: orgOf(request), ownerType: body.ownerType, ownerId: body.ownerId,
      fileName: body.fileName, mimeType: body.mimeType, content: new Uint8Array(content),
      templateId: body.templateId ?? null, idempotencyKey: body.idempotencyKey ?? null,
      uploadedBy: body.uploadedBy ?? null, isPrivate: body.isPrivate ?? true,
    });
    reply.code(201);
    return { data: result.file, deduplicated: result.deduplicated };
  });

  app.get('/documents/files', async (request) => {
    const q = listFilesQuerySchema.parse(request.query);
    const items = await listFilesUseCase(deps, {
      organizationId: orgOf(request), ownerType: q.ownerType, ownerId: q.ownerId,
    });
    return { data: items, total: items.length };
  });

  app.get('/documents/files/:id', async (request) => {
    const { id } = request.params as { id: string };
    const file = await deps.files.findById(orgOf(request), id);
    if (file === null) {
      throw new DocumentsError('STORED_FILE_NOT_FOUND', 'فایل یافت نشد: ' + id, 404);
    }
    return { data: file };
  });

  app.get('/documents/files/:id/url', async (request) => {
    const { id } = request.params as { id: string };
    const q = fileUrlQuerySchema.parse(request.query);
    const result = await getFileUrlUseCase(deps, {
      organizationId: orgOf(request), fileId: id, expiresInSeconds: q.expiresIn,
    });
    return { data: { url: result.url, expiresInSeconds: result.expiresInSeconds, fileId: result.file.id } };
  });

  // GET /documents/files/:id/content — دانلود بایت فایل سازمان خودی (برای نمایش تصویر).
  app.get('/documents/files/:id/content', async (request, reply) => {
    const { id } = request.params as { id: string };
    const file = await deps.files.findById(orgOf(request), id);
    if (file === null) {
      throw new DocumentsError('STORED_FILE_NOT_FOUND', 'فایل یافت نشد: ' + id, 404);
    }
    const content = await deps.storage.get(file.storageKey);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Length', content.byteLength)
      .send(Buffer.from(content));
  });

  // GET /documents/public/catalog/:ownerId/files — فهرست تصاویر عمومی یک محصول (بدون احراز).
  app.get('/documents/public/catalog/:ownerId/files', async (request) => {
    const { ownerId } = request.params as { ownerId: string };
    const items = await deps.files.listPublicByOwner('catalog', ownerId);
    return {
      data: items.map((f) => ({
        id: f.id,
        fileName: f.fileName,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        contentUrl: '/documents/public/files/' + f.id + '/content',
      })),
      total: items.length,
    };
  });

  // بایت فایل‌ها ممکن است cross-origin در <img> جاسازی شوند؛ هلمت سراسری
  // CORP=same-origin می‌گذارد، پس برای همین دو route روی cross-origin بازنویسی می‌کنیم.
  app.addHook('onSend', async (request, reply) => {
    const url = request.url.split('?')[0];
    if (url.includes('/documents/') && url.endsWith('/content')) {
      reply.header('Cross-Origin-Resource-Policy', 'cross-origin');
    }
  });

  // GET /documents/public/files/:id/content — دانلود بایت فایل عمومی (بدون احراز).
  app.get('/documents/public/files/:id/content', async (request, reply) => {
    const { id } = request.params as { id: string };
    const file = await deps.files.findPublicById(id);
    if (file === null) {
      throw new DocumentsError('STORED_FILE_NOT_FOUND', 'فایل یافت نشد: ' + id, 404);
    }
    const content = await deps.storage.get(file.storageKey);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Length', content.byteLength)
      .send(Buffer.from(content));
  });
}
