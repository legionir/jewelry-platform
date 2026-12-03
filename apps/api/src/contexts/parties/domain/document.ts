/**
 * Parties context — موجودیت «سند» (Document) و قواعد امنیتی آپلود.
 *
 * قواعد امنیتی:
 * - whitelist نوع MIME (فقط فرمت‌های مجاز).
 * - محدودیت حجم (پیش‌فرض ۱۰ مگابایت).
 * - پاک‌سازی نام فایل (بدون path traversal یا کاراکتر خطرناک).
 * - محاسبه checksum (sha256) برای dedup و صحت.
 * - دسترسی سند خصوصی فقط برای سازمان مالک.
 */

import {
  FileTooLargeError,
  InvalidFileNameError,
  InvalidMimeTypeError,
} from './errors.js';

/** انواع مالک سند. */
export const DOCUMENT_OWNER_TYPES = [
  'party',
  'catalog',
  'order',
  'organization',
] as const;

export type DocumentOwnerType = (typeof DOCUMENT_OWNER_TYPES)[number];

/** انواع MIME مجاز برای آپلود. */
export const ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'application/pdf',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

/** حداکثر حجم فایل مجاز: ۱۰ مگابایت. */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/** موجودیت سند. */
export interface Document {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: DocumentOwnerType;
  readonly ownerId: string;
  fileName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  /** کلید ذخیره‌سازی در S3/MinIO. */
  storageKey: string;
  /** checksum محتوای فایل (sha256 hex). */
  checksum: string;
  uploadedBy: string | null;
  uploadedAt: Date;
  isPrivate: boolean;
}

/** ورودی ساخت سند. */
export interface CreateDocumentInput {
  id: string;
  organizationId: string;
  ownerType: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  uploadedBy?: string | null;
  isPrivate?: boolean;
  uploadedAt: Date;
}

/** بررسی معتبر بودن نوع MIME. */
export function isAllowedMimeType(value: string): value is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(value);
}

/** بررسی معتبر بودن نوع مالک. */
export function isDocumentOwnerType(value: string): value is DocumentOwnerType {
  return (DOCUMENT_OWNER_TYPES as readonly string[]).includes(value);
}

/** نام‌های رزروشده‌ی سیستم‌عامل (Windows device names) — بدون پسوند هم رد می‌شوند. */
const RESERVED_FILE_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

/** کاراکترهای کنترلی C0/DEL که در نام فایل مجاز نیستند. */
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/** پسوندهای مجاز سند (باید با whitelist MIME هم‌راستا باشد). */
const ALLOWED_FILE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'pdf']);

/**
 * پاک‌سازی نام فایل: حذف مسیر، کاراکترهای خطرناک و path traversal.
 * نام باید پسوند مجاز داشته باشد؛ در غیر این صورت InvalidFileNameError پرتاب می‌شود.
 */
export function sanitizeFileName(fileName: string): string {
  if (typeof fileName !== 'string') {
    throw new InvalidFileNameError(String(fileName));
  }
  // هر کاراکتر کنترلی (شامل NUL) در نام فایل مجاز نیست.
  if (CONTROL_CHARS.test(fileName)) {
    throw new InvalidFileNameError(fileName);
  }
  const base = fileName.trim();
  if (base.length === 0 || base.length > 255) {
    throw new InvalidFileNameError(fileName);
  }
  // path traversal یا جداکننده مسیر در نام فایل مجاز نیست.
  if (base.includes('..') || base.includes('/') || base.includes('\\')) {
    throw new InvalidFileNameError(fileName);
  }
  // نقطه‌ی ابتدایی/پایانی (فایل مخفی یا نام بی‌پسوند) و نام‌های رزروشده مجاز نیستند.
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) {
    throw new InvalidFileNameError(fileName);
  }
  if (RESERVED_FILE_NAMES.has(base.slice(0, dot).toUpperCase())) {
    throw new InvalidFileNameError(fileName);
  }
  // پسوند باید در whitelist باشد (جلوگیری از نام‌های بدون پسوند مثل passwd).
  if (!ALLOWED_FILE_EXTENSIONS.has(base.slice(dot + 1).toLowerCase())) {
    throw new InvalidFileNameError(fileName);
  }
  // فقط حروف، اعداد، خط تیره، زیرخط، نقطه و فاصله مجاز است.
  if (!/^[\p{L}\p{N}._ -]+$/u.test(base)) {
    throw new InvalidFileNameError(fileName);
  }
  return base;
}

/** ساخت کلید ذخیره‌سازی امن (بدون اطلاعات مسیر کاربر). */
export function buildStorageKey(
  organizationId: string,
  documentId: string,
  fileName: string,
): string {
  const safe = sanitizeFileName(fileName);
  return `orgs/${organizationId}/documents/${documentId}-${safe}`;
}

/** ساخت سند با اعتبارسنجی کامل. */
export function createDocument(input: CreateDocumentInput): Document {
  if (!isDocumentOwnerType(input.ownerType)) {
    throw new InvalidMimeTypeError(`نوع مالک سند نامعتبر است: ${input.ownerType}`);
  }
  if (!isAllowedMimeType(input.mimeType)) {
    throw new InvalidMimeTypeError(input.mimeType);
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 0) {
    throw new FileTooLargeError(input.sizeBytes, MAX_FILE_SIZE_BYTES);
  }
  if (input.sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new FileTooLargeError(input.sizeBytes, MAX_FILE_SIZE_BYTES);
  }
  const fileName = sanitizeFileName(input.fileName);
  const storageKey = buildStorageKey(input.organizationId, input.id, fileName);
  return {
    id: input.id,
    organizationId: input.organizationId,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    fileName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    storageKey,
    checksum: input.checksum,
    uploadedBy: input.uploadedBy ?? null,
    uploadedAt: input.uploadedAt,
    isPrivate: input.isPrivate ?? true,
  };
}
