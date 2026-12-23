import { describe, expect, it } from 'vitest';
import pino from 'pino';
import { REDACT_CENSOR, REDACT_PATHS } from './logging.js';

/** لاگ‌گیر حافظه‌ای برای بازرسی خروجی JSON بدون نوشتن روی stdout. */
function captureLogger() {
  const lines: string[] = [];
  const stream = {
    write(chunk: string) {
      lines.push(chunk);
    },
  };
  const logger = pino(
    { level: 'info', redact: { paths: [...REDACT_PATHS], censor: REDACT_CENSOR } },
    stream,
  );
  return { logger, lines };
}

describe('redaction لاگ ساخت‌یافته — لاگ بدون داده حساس (QLT-06)', () => {
  it('شماره تماس، کد OTP، توکن و کلیدها در خروجی لاگ پوشانده می‌شوند', () => {
    const { logger, lines } = captureLogger();
    const phone = '09121234567';
    const otp = '123456';
    const token = 'tok_live_abcdef123456';

    logger.info(
      {
        phone,
        user: { phone, nationalId: '0012345678' },
        otpCode: otp,
        accessToken: token,
        password: 'hunter2',
        apiKey: 'ak_live_zzz',
      },
      'otp issued',
    );

    const out = lines.join('\n');
    expect(out).toContain(REDACT_CENSOR);
    for (const leaked of [phone, otp, token, 'hunter2', 'ak_live_zzz', '0012345678']) {
      expect(out).not.toContain(leaked);
    }
  });

  it('هدرهای حساس درخواست (Authorization، cookie، کلید پلتفرم) پوشانده می‌شوند', () => {
    const { logger, lines } = captureLogger();
    const bearer = 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig';
    const platformKey = 'platform-key-should-not-leak';

    logger.info(
      {
        req: {
          method: 'POST',
          url: '/auth/otp/request',
          headers: {
            authorization: bearer,
            cookie: 'jip_session=abc123',
            'x-platform-key': platformKey,
          },
        },
      },
      'request completed',
    );

    const out = lines.join('\n');
    expect(out).toContain(REDACT_CENSOR);
    for (const leaked of [bearer, 'jip_session=abc123', platformKey]) {
      expect(out).not.toContain(leaked);
    }
  });

  it('فیلدهای غیرحساس دست‌نخورده می‌مانند', () => {
    const { logger, lines } = captureLogger();
    logger.info({ organizationId: 'org-1', statusCode: 201, route: '/parties' }, 'ok');
    const out = lines.join('\n');
    expect(out).toContain('org-1');
    expect(out).toContain('/parties');
    expect(out).not.toContain(REDACT_CENSOR);
  });
});
