/**
 * Documents — generic file service (dev/local) with HMAC signed URLs.
 * The signing secret comes from DOCUMENT_SIGNING_SECRET env in production;
 * the dev default below is only a fallback for local development.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FileStorage, PutResult } from '../application/ports.js';

const DEV_SECRET = 'dev-only-documents-signing-secret';

export class LocalFileService implements FileStorage {
  private readonly objects = new Map<string, { content: Uint8Array; mimeType: string }>();
  private readonly secret: string;
  private readonly previousSecret: string | undefined;

  constructor(secret?: string, previousSecret?: string) {
    this.secret = secret ?? process.env.DOCUMENT_SIGNING_SECRET ?? this.devSecret();
    this.previousSecret =
      previousSecret ?? process.env.DOCUMENT_SIGNING_PREVIOUS_SECRET;
  }

  async put(key: string, content: Uint8Array, mimeType: string): Promise<PutResult> {
    this.objects.set(key, { content, mimeType });
    const checksum = createHash('sha256').update(content).digest('hex');
    return { storageKey: key, checksum, sizeBytes: content.byteLength };
  }

  async get(key: string): Promise<Uint8Array> {
    const obj = this.objects.get(key);
    if (obj === undefined) {
      throw new Error('محتوایی برای کلید ' + key + ' یافت نشد.');
    }
    return obj.content;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async signedUrl(key: string, expiresInSeconds: number): Promise<string> {
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const signature = this.sign(key, expires);
    const encodedKey = encodeURIComponent(key);
    return 'https://storage.example.com/' + encodedKey + '?expires=' + expires + '&signature=' + signature;
  }

  async verifySignature(url: string): Promise<boolean> {
    try {
      const parsed = new URL(url);
      const rawPath = parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname;
      const key = decodeURIComponent(rawPath);
      const expires = Number(parsed.searchParams.get('expires'));
      const signature = parsed.searchParams.get('signature') ?? '';
      if (!Number.isFinite(expires) || Date.now() / 1000 > expires) {
        return false;
      }
      const candidates = [this.secret, ...(this.previousSecret !== undefined ? [this.previousSecret] : [])];
      return candidates.some((secret) => {
        const expected = this.signWith(secret, key, expires);
        const a = Buffer.from(signature);
        const b = Buffer.from(expected);
        return a.length === b.length && timingSafeEqual(a, b);
      });
    } catch {
      return false;
    }
  }

  private sign(key: string, expires: number): string {
    return this.signWith(this.secret, key, expires);
  }

  private signWith(secret: string, key: string, expires: number): string {
    return createHmac('sha256', secret).update(key + ':' + expires).digest('hex');
  }

  /** مقدار dev فقط در محیط‌های غیر production؛ در production نبودِ secret خطای صریح است. */
  private devSecret(): string {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('DOCUMENT_SIGNING_SECRET is required in production');
    }
    return DEV_SECRET;
  }
}
