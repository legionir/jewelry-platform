import { describe, expect, it } from 'vitest';
import { LocalFileService } from './file-service.js';

describe('LocalFileService — پنجرهٔ چرخش DOCUMENT_SIGNING_SECRET (0.6)', () => {
  it('لینک امضاشده با کلید قبلی در پنجرهٔ چرخش معتبر است و پس از حذف کلید قبلی رد می‌شود', async () => {
    const older = 'old-document-signing-secret-0123456789';
    const newer = 'new-document-signing-secret-0123456789';
    const oldService = new LocalFileService(older);
    const url = await oldService.signedUrl('docs/a.pdf', 600);

    const rotating = new LocalFileService(newer, older);
    expect(await rotating.verifySignature(url)).toBe(true);
    const newUrl = await rotating.signedUrl('docs/b.pdf', 600);
    expect(await rotating.verifySignature(newUrl)).toBe(true);

    const afterWindow = new LocalFileService(newer);
    expect(await afterWindow.verifySignature(url)).toBe(false);
    expect(await afterWindow.verifySignature(newUrl)).toBe(true);
  });
});
