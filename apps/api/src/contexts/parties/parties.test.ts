/**
 * تست‌های context parties با repositoryهای in-memory و InMemoryDocumentStorage.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryPartyRepository,
  InMemoryContactRepository,
  InMemoryDocumentRepository,
  InMemoryDocumentStorage,
} from './infrastructure/in-memory.repositories.js';
import { createPartyUseCase } from './application/create-party.js';
import { listParties } from './application/list-parties.js';
import { addContact } from './application/add-contact.js';
import { setPrimaryContactUseCase } from './application/set-primary-contact.js';
import { uploadDocument } from './application/upload-document.js';
import { getDocumentUrl } from './application/get-document-url.js';
import { systemClock, uuidGenerator } from './application/ports.js';
import {
  InvalidPartyTypeError,
  InvalidMimeTypeError,
  FileTooLargeError,
  InvalidFileNameError,
  DocumentAccessDeniedError,
} from './domain/errors.js';
import { sanitizeFileName } from './domain/document.js';

const clock = systemClock;
const idGenerator = uuidGenerator;

function makeDeps() {
  const partyRepository = new InMemoryPartyRepository();
  const contactRepository = new InMemoryContactRepository();
  const documentRepository = new InMemoryDocumentRepository();
  const storage = new InMemoryDocumentStorage();
  return { partyRepository, contactRepository, documentRepository, storage };
}

const ORG = 'org-1';

async function createParty(deps: ReturnType<typeof makeDeps>, overrides: Record<string, unknown> = {}) {
  return createPartyUseCase(
    { partyRepository: deps.partyRepository, idGenerator, clock },
    {
      organizationId: ORG,
      type: 'customer',
      name: 'مشتری نمونه',
      ...overrides,
    },
  );
}

describe('createPartyUseCase', () => {
  it('طرف حساب معتبر می‌سازد', async () => {
    const deps = makeDeps();
    const party = await createParty(deps);
    expect(party.type).toBe('customer');
    expect(party.isActive).toBe(true);
    expect(party.name).toBe('مشتری نمونه');
  });

  it('نوع نامعتبر خطای InvalidPartyTypeError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createParty(deps, { type: 'alien' }),
    ).rejects.toThrow(InvalidPartyTypeError);
  });

  it('کد ملی نامعتبر خطا می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      createParty(deps, { nationalId: '12345' }),
    ).rejects.toThrow(InvalidPartyTypeError);
  });
});

describe('listParties', () => {
  it('فیلتر type و pagination کار می‌کند', async () => {
    const deps = makeDeps();
    await createParty(deps, { name: 'مشتری ۱', type: 'customer' });
    await createParty(deps, { name: 'تأمین‌کننده ۱', type: 'supplier' });
    await createParty(deps, { name: 'مشتری ۲', type: 'customer' });

    const customers = await listParties(
      { partyRepository: deps.partyRepository },
      { organizationId: ORG, type: 'customer' },
    );
    expect(customers.total).toBe(2);

    const page = await listParties(
      { partyRepository: deps.partyRepository },
      { organizationId: ORG, page: 1, pageSize: 2 },
    );
    expect(page.items.length).toBe(2);
    expect(page.total).toBe(3);
    expect(page.totalPages).toBe(2);
  });
});

describe('contacts', () => {
  it('افزودن مخاطب و تعیین فقط یک primary', async () => {
    const deps = makeDeps();
    const party = await createParty(deps);
    const c1 = await addContact(
      {
        partyRepository: deps.partyRepository,
        contactRepository: deps.contactRepository,
        idGenerator,
        clock,
      },
      { partyId: party.id, label: 'مدیر فروش', isPrimary: true },
    );
    const c2 = await addContact(
      {
        partyRepository: deps.partyRepository,
        contactRepository: deps.contactRepository,
        idGenerator,
        clock,
      },
      { partyId: party.id, label: 'حسابدار' },
    );
    expect(c1.isPrimary).toBe(true);
    expect(c2.isPrimary).toBe(false);

    const updated = await setPrimaryContactUseCase(
      { contactRepository: deps.contactRepository },
      party.id,
      c2.id,
    );
    const primary = updated.filter((c) => c.isPrimary);
    expect(primary.length).toBe(1);
    expect(primary[0].id).toBe(c2.id);
  });
});

describe('uploadDocument security', () => {
  it('آپلود با MIME مجاز موفق است و checksum تولید می‌شود', async () => {
    const deps = makeDeps();
    const party = await createParty(deps);
    const content = new Uint8Array([1, 2, 3, 4]);
    const result = await uploadDocument(
      {
        documentRepository: deps.documentRepository,
        storage: deps.storage,
        idGenerator,
        clock,
      },
      {
        organizationId: ORG,
        ownerType: 'party',
        ownerId: party.id,
        fileName: 'فاکتور.png',
        mimeType: 'image/png',
        content,
      },
    );
    expect(result.document.checksum).not.toBe('');
    expect(result.document.storageKey).toContain('orgs');
    expect(result.deduplicated).toBe(false);
  });

  it('MIME نامعتبر خطای InvalidMimeTypeError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      uploadDocument(
        {
          documentRepository: deps.documentRepository,
          storage: deps.storage,
          idGenerator,
          clock,
        },
        {
          organizationId: ORG,
          ownerType: 'party',
          ownerId: 'p1',
          fileName: 'malware.exe',
          mimeType: 'application/x-msdownload',
          content: new Uint8Array([1]),
        },
      ),
    ).rejects.toThrow(InvalidMimeTypeError);
  });

  it('حجم زیاد خطای FileTooLargeError می‌دهد', async () => {
    const deps = makeDeps();
    const big = new Uint8Array(11 * 1024 * 1024);
    await expect(
      uploadDocument(
        {
          documentRepository: deps.documentRepository,
          storage: deps.storage,
          idGenerator,
          clock,
        },
        {
          organizationId: ORG,
          ownerType: 'party',
          ownerId: 'p1',
          fileName: 'big.png',
          mimeType: 'image/png',
          content: big,
        },
      ),
    ).rejects.toThrow(FileTooLargeError);
  });

  it('نام فایل خطرناک خطای InvalidFileNameError می‌دهد', async () => {
    const deps = makeDeps();
    await expect(
      uploadDocument(
        {
          documentRepository: deps.documentRepository,
          storage: deps.storage,
          idGenerator,
          clock,
        },
        {
          organizationId: ORG,
          ownerType: 'party',
          ownerId: 'p1',
          fileName: '../../etc/passwd',
          mimeType: 'image/png',
          content: new Uint8Array([1]),
        },
      ),
    ).rejects.toThrow(InvalidFileNameError);
  });
});

describe('sanitizeFileName hardening', () => {
  it('نام‌های رزروشده و بدون پسوند (passwd) را رد می‌کند', () => {
    for (const name of ['passwd', 'CON', 'NUL.txt', 'COM1', 'LPT9.pdf']) {
      expect(() => sanitizeFileName(name)).toThrow(InvalidFileNameError);
    }
  });

  it('کاراکتر کنترلی و نقطه‌ی ابتدایی/پایانی را رد می‌کند', () => {
    for (const name of ['a\u0001b.png', 'evil\u007f.png', '.env', 'trailing.']) {
      expect(() => sanitizeFileName(name)).toThrow(InvalidFileNameError);
    }
  });

  it('نام سالم را بدون تغییر برمی‌گرداند', () => {
    expect(sanitizeFileName('فاکتور.png')).toBe('فاکتور.png');
    expect(sanitizeFileName('  doc.pdf  ')).toBe('doc.pdf');
  });
});

describe('getDocumentUrl', () => {
  it('signed URL با expiry تولید می‌شود', async () => {
    const deps = makeDeps();
    const party = await createParty(deps);
    const { document } = await uploadDocument(
      {
        documentRepository: deps.documentRepository,
        storage: deps.storage,
        idGenerator,
        clock,
      },
      {
        organizationId: ORG,
        ownerType: 'party',
        ownerId: party.id,
        fileName: 'doc.pdf',
        mimeType: 'application/pdf',
        content: new Uint8Array([9, 9, 9]),
      },
    );
    const { url, expiresInSeconds } = await getDocumentUrl(
      { documentRepository: deps.documentRepository, storage: deps.storage },
      { documentId: document.id, organizationId: ORG, expiresInSeconds: 60 },
    );
    expect(url).toContain('token=');
    expect(expiresInSeconds).toBe(60);
  });

  it('سند خصوصی برای سازمان دیگر خطای DocumentAccessDeniedError می‌دهد', async () => {
    const deps = makeDeps();
    const party = await createParty(deps);
    const { document } = await uploadDocument(
      {
        documentRepository: deps.documentRepository,
        storage: deps.storage,
        idGenerator,
        clock,
      },
      {
        organizationId: ORG,
        ownerType: 'party',
        ownerId: party.id,
        fileName: 'private.pdf',
        mimeType: 'application/pdf',
        content: new Uint8Array([7]),
        isPrivate: true,
      },
    );
    await expect(
      getDocumentUrl(
        { documentRepository: deps.documentRepository, storage: deps.storage },
        { documentId: document.id, organizationId: 'org-other' },
      ),
    ).rejects.toThrow(DocumentAccessDeniedError);
  });
});
