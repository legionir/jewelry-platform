/** Documents routes tests. */
import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerDocumentsRoutes } from './presentation/documents.routes.js';
import { InMemoryDocumentTemplateRepository, InMemoryStoredFileRepository, InMemoryTemplateVersionRepository } from './infrastructure/in-memory.repositories.js';
import { LocalFileService } from './infrastructure/file-service.js';

function buildApp() {
  const app = Fastify();
  let n = 0;
  registerDocumentsRoutes(app, {
    templates: new InMemoryDocumentTemplateRepository(),
    versions: new InMemoryTemplateVersionRepository(),
    files: new InMemoryStoredFileRepository(),
    storage: new LocalFileService('route-test-secret'),
    clock: { now: () => new Date('2026-02-10T00:00:00.000Z') },
    idGenerator: { generate: () => 'r-' + (++n) },
  });
  return app;
}

function b64(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64');
}

describe('documents routes', () => {
  it('requires tenant header', async () => {
    const app = buildApp();
    const r = await app.inject({ method: 'GET', url: '/documents/templates' });
    expect(r.statusCode).toBe(400);
  });

  it('creates template + version + uploads file + signs url', async () => {
    const app = buildApp();
    const h = { 'x-organization-id': 'o1' };
    const t = await app.inject({ method: 'POST', url: '/documents/templates', headers: h, payload: { code: 'INV', name: 'فاکتور' } });
    expect(t.statusCode).toBe(201);
    const templateId = t.json().data.id;
    const v = await app.inject({
      method: 'POST', url: '/documents/templates/' + templateId + '/versions', headers: h,
      payload: { schema: '{"title":"v1"}', effectiveFrom: '2026-01-01T00:00:00.000Z' },
    });
    expect(v.statusCode).toBe(201);
    const up = await app.inject({
      method: 'POST', url: '/documents/files', headers: h,
      payload: {
        ownerType: 'party', ownerId: 'p1', fileName: 'doc.pdf',
        mimeType: 'application/pdf', contentBase64: b64('file-bytes'),
        templateId, idempotencyKey: 'idem-1',
      },
    });
    expect(up.statusCode).toBe(201);
    expect(up.json().data.templateVersion).toBe(1);
    const fileId = up.json().data.id;
    const u = await app.inject({ method: 'GET', url: '/documents/files/' + fileId + '/url?expiresIn=600', headers: h });
    expect(u.statusCode).toBe(200);
    expect(u.json().data.url.includes('signature=')).toBe(true);
    const other = await app.inject({ method: 'GET', url: '/documents/files/' + fileId, headers: { 'x-organization-id': 'o2' } });
    expect(other.statusCode).toBe(404);
  });

  it('serves file bytes and exposes only public files publicly', async () => {
    const app = buildApp();
    const h = { 'x-organization-id': 'o1' };
    const pub = await app.inject({
      method: 'POST', url: '/documents/files', headers: h,
      payload: {
        ownerType: 'catalog', ownerId: 'sku-1', fileName: 'ring.png',
        mimeType: 'image/png', contentBase64: b64('png-bytes-1'), isPrivate: false,
      },
    });
    expect(pub.statusCode).toBe(201);
    const pubId = pub.json().data.id;
    const priv = await app.inject({
      method: 'POST', url: '/documents/files', headers: h,
      payload: {
        ownerType: 'catalog', ownerId: 'sku-1', fileName: 'cert.pdf',
        mimeType: 'application/pdf', contentBase64: b64('pdf-bytes'), isPrivate: true,
      },
    });
    expect(priv.statusCode).toBe(201);
    const privId = priv.json().data.id;
    const content = await app.inject({ method: 'GET', url: '/documents/files/' + pubId + '/content', headers: h });
    expect(content.statusCode).toBe(200);
    expect(content.headers['content-type']).toBe('image/png');
    const pubContent = await app.inject({ method: 'GET', url: '/documents/public/files/' + pubId + '/content' });
    expect(pubContent.statusCode).toBe(200);
    const privContent = await app.inject({ method: 'GET', url: '/documents/public/files/' + privId + '/content' });
    expect(privContent.statusCode).toBe(404);
    const list = await app.inject({ method: 'GET', url: '/documents/public/catalog/sku-1/files' });
    expect(list.statusCode).toBe(200);
    expect(list.json().total).toBe(1);
    expect(list.json().data[0].id).toBe(pubId);
    expect(list.json().data[0].contentUrl).toBe('/documents/public/files/' + pubId + '/content');
  });

  it('rejects invalid mime and duplicate template code', async () => {
    const app = buildApp();
    const h = { 'x-organization-id': 'o1' };
    const bad = await app.inject({
      method: 'POST', url: '/documents/files', headers: h,
      payload: {
        ownerType: 'party', ownerId: 'p1', fileName: 'x.exe',
        mimeType: 'application/x-exe', contentBase64: b64('zzz'),
      },
    });
    expect(bad.statusCode).toBe(422);
    const t1 = await app.inject({ method: 'POST', url: '/documents/templates', headers: h, payload: { code: 'DUP', name: 'a' } });
    expect(t1.statusCode).toBe(201);
    const t2 = await app.inject({ method: 'POST', url: '/documents/templates', headers: h, payload: { code: 'DUP', name: 'b' } });
    expect(t2.statusCode).toBe(409);
  });
});
