import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const base: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://user:pass@db:5432/jip',
  REDIS_URL: 'redis://redis:6379',
  S3_ENDPOINT: 'https://s3.example.com',
  S3_REGION: 'ir-thr-c2',
  S3_ACCESS_KEY: 'ak',
  S3_SECRET_KEY: 'sk',
  S3_BUCKET: 'jip-prod',
  JWT_SECRET: 'p'.repeat(48),
  OTP_SECRET: 'o'.repeat(48),
  PLATFORM_ADMIN_KEY: 'k'.repeat(48),
  DOCUMENT_SIGNING_SECRET: 's'.repeat(48),
};

describe('parseEnv — الزام کلیدها در production (API-B-04)', () => {
  it('با کلیدهای کامل در production معتبر است', () => {
    const env = parseEnv(base);
    expect(env.NODE_ENV).toBe('production');
    expect(env.DOCUMENT_SIGNING_SECRET).toBe('s'.repeat(48));
  });

  it('نبود PLATFORM_ADMIN_KEY در production خطای صریح می‌دهد', () => {
    const { PLATFORM_ADMIN_KEY: _omit, ...rest } = base;
    expect(() => parseEnv(rest)).toThrow(/PLATFORM_ADMIN_KEY/);
  });

  it('نبود DOCUMENT_SIGNING_SECRET در production خطای صریح می‌دهد', () => {
    const { DOCUMENT_SIGNING_SECRET: _omit, ...rest } = base;
    expect(() => parseEnv(rest)).toThrow(/DOCUMENT_SIGNING_SECRET/);
  });

  it('DOCUMENT_SIGNING_SECRET کوتاه‌تر از ۳۲ کاراکتر رد می‌شود', () => {
    expect(() => parseEnv({ ...base, DOCUMENT_SIGNING_SECRET: 'short' })).toThrow();
  });

  it('در محیط غیر production نبود DOCUMENT_SIGNING_SECRET مجاز است (fallback فقط dev)', () => {
    const { DOCUMENT_SIGNING_SECRET: _omit, ...rest } = base;
    const env = parseEnv({ ...rest, NODE_ENV: 'development' });
    expect(env.DOCUMENT_SIGNING_SECRET).toBeUndefined();
  });

  it('secretهای قبلی چرخش اگر تنظیم شوند حداقل ۳۲ کاراکتر می‌خواهند', () => {
    expect(() => parseEnv({ ...base, JWT_PREVIOUS_SECRET: 'short' })).toThrow(/JWT_PREVIOUS_SECRET/);
    expect(() => parseEnv({ ...base, DOCUMENT_SIGNING_PREVIOUS_SECRET: 'short' })).toThrow(/DOCUMENT_SIGNING_PREVIOUS_SECRET/);
    const env = parseEnv({ ...base, JWT_PREVIOUS_SECRET: 'p'.repeat(40), DOCUMENT_SIGNING_PREVIOUS_SECRET: 'q'.repeat(40) });
    expect(env.JWT_PREVIOUS_SECRET).toBe('p'.repeat(40));
    expect(env.DOCUMENT_SIGNING_PREVIOUS_SECRET).toBe('q'.repeat(40));
  });
});
