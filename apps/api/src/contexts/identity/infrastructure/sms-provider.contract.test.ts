/**
 * Identity — تست قراردادی ارائه‌دهندهٔ پیامک HTTP و factory انتخاب provider.
 *
 * یک سرور HTTP محلی نقش smsir/kavenegar را بازی می‌کند تا قرارداد سیم
 * (POST /send، هدر Authorization، بدنهٔ JSON) و نگاشت خطا به
 * SMS_PROVIDER_UNAVAILABLE (502) و rollback چالش OTP اثبات شود.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  FakeSmsProvider,
  HttpSmsProvider,
  createSmsProvider,
} from './sms-provider.js';
import { InMemoryOtpRepository } from './in-memory.repositories.js';
import { requestOtp } from '../application/request-otp.js';
import { systemClock, uuidGenerator } from '../application/ports.js';

interface Recorded {
  method: string;
  url: string;
  authorization: string | undefined;
  contentType: string | undefined;
  body: Record<string, unknown>;
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let text = '';
    req.on('data', (chunk) => {
      text += String(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(text) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const PHONE = '09121234567';
const OTP_SECRET = 'test-otp-pepper';

describe('قرارداد HttpSmsProvider (identity)', () => {
  let server: Server;
  let baseUrl = '';
  let fail = false;
  const recorded: Recorded[] = [];

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const url = req.url ?? '/';
      const body = req.method === 'POST' ? await readBody(req) : {};
      recorded.push({
        method: req.method ?? '',
        url,
        authorization: req.headers['authorization'] as string | undefined,
        contentType: req.headers['content-type'] as string | undefined,
        body,
      });
      if (url.startsWith('/slow/')) {
        return;
      }
      if (req.method === 'POST' && url.endsWith('/send')) {
        if (url.startsWith('/fail500/') || fail) {
          sendJson(res, 500, { error: 'upstream' });
          return;
        }
        sendJson(res, 200, { ok: true });
        return;
      }
      sendJson(res, 404, { error: 'not found' });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = 'http://127.0.0.1:' + String(port);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('sendOtp قرارداد سیم را رعایت می‌کند (POST/JSON/Bearer/متن حاوی کد)', async () => {
    recorded.length = 0;
    const sms = new HttpSmsProvider({ provider: 'smsir', baseUrl, apiKey: 'sms-key' });
    await sms.sendOtp(PHONE, '123456');
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({
      method: 'POST',
      url: '/send',
      authorization: 'Bearer sms-key',
      contentType: 'application/json',
      body: { phone: PHONE },
    });
    expect(String(recorded[0]?.body['message'])).toContain('123456');
    // بدون کلید، هدر Authorization ارسال نمی‌شود.
    recorded.length = 0;
    const noKey = new HttpSmsProvider({ provider: 'kavenegar', baseUrl });
    await noKey.sendOtp(PHONE, '654321');
    expect(recorded[0]?.authorization).toBeUndefined();
  });

  it('HTTP ناموفق و timeout به SMS_PROVIDER_UNAVAILABLE (۵۰۲) نگاشت می‌شوند', async () => {
    const failing = new HttpSmsProvider({ provider: 'smsir', baseUrl: baseUrl + '/fail500' });
    await expect(failing.sendOtp(PHONE, '111111')).rejects.toMatchObject({
      code: 'SMS_PROVIDER_UNAVAILABLE',
      statusCode: 502,
    });
    await expect(failing.sendOtp(PHONE, '111111')).rejects.toThrowError(/HTTP 500/);
    const slow = new HttpSmsProvider({
      provider: 'kavenegar',
      baseUrl: baseUrl + '/slow',
      timeoutMs: 40,
    });
    await expect(slow.sendOtp(PHONE, '222222')).rejects.toMatchObject({
      code: 'SMS_PROVIDER_UNAVAILABLE',
      statusCode: 502,
    });
    await expect(slow.sendOtp(PHONE, '222222')).rejects.toThrowError(/timeout/);
  });

  it('factory: fake فقط غیر-production، production با fake خطا، واقعی بدون baseUrl خطا', () => {
    expect(createSmsProvider({})).toBeInstanceOf(FakeSmsProvider);
    expect(() => createSmsProvider({ nodeEnv: 'production' })).toThrowError(/SMS_PROVIDER=fake/);
    expect(() => createSmsProvider({ smsProvider: 'smsir' })).toThrowError(
      /SMS_PROVIDER_BASE_URL/,
    );
    expect(() => createSmsProvider({ smsProvider: 'weird' })).toThrowError(/ناشناخته/);
    const real = createSmsProvider({
      nodeEnv: 'production',
      smsProvider: 'kavenegar',
      smsBaseUrl: baseUrl,
      smsApiKey: 'k',
      smsTimeoutMs: 2000,
    });
    expect(real).toBeInstanceOf(HttpSmsProvider);
  });

  it('شکست ارسال پیامک چالش OTP یتیم و سهمیهٔ rate-limit باقی نمی‌گذارد', async () => {
    fail = true;
    const otpRepository = new InMemoryOtpRepository();
    const deps = {
      otpRepository,
      smsProvider: new HttpSmsProvider({ provider: 'smsir', baseUrl }),
      clock: systemClock,
      idGenerator: uuidGenerator,
      otpSecret: OTP_SECRET,
    };
    await expect(requestOtp(deps, { phone: PHONE })).rejects.toMatchObject({
      code: 'SMS_PROVIDER_UNAVAILABLE',
      statusCode: 502,
    });
    expect(await otpRepository.countRecent(PHONE, 'login', new Date(0))).toBe(0);
    expect(await otpRepository.findActive(PHONE, 'login', new Date())).toBeNull();

    // پس از بازیابی provider، همان کاربر می‌تواند بلافاصله و بدون 429 درخواست کند.
    fail = false;
    const ok = await requestOtp(deps, { phone: PHONE });
    expect(ok.phone).toBe(PHONE);
    expect(await otpRepository.countRecent(PHONE, 'login', new Date(0))).toBe(1);
    expect(await otpRepository.findActive(PHONE, 'login', new Date())).not.toBeNull();
  });
});
