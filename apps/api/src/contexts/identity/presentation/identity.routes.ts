/**
 * Identity context — routeهای احراز هویت (Fastify).
 *
 * routeها نازک هستند: اعتبارسنجی ورودی با zod، فراخوانی use case، و نگاشت خطا
 * به پاسخ استاندارد {error:{code,message}} (که error handler سراسری انجام می‌دهد).
 *
 * routeها به‌صورت factory ساخته می‌شوند تا در تست‌ها با وابستگی‌های in-memory
 * تزریق شوند و نیازی به PostgreSQL نباشد.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requestOtp } from '../application/request-otp.js';
import { verifyOtp } from '../application/verify-otp.js';
import { refreshSession } from '../application/refresh-session.js';
import { logout, logoutAll } from '../application/logout.js';
import type {
  Clock,
  IdGenerator,
  OtpRepository,
  SessionRepository,
  SmsProvider,
  UserRepository,
} from '../application/ports.js';

/** schema ورودی درخواست OTP. */
const requestOtpSchema = z.object({
  phone: z.string().min(1),
});

/** schema ورودی تأیید OTP. */
const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(20),
  code: z.string().regex(/^\d{6}$/),
});

/** schema ورودی refresh و logout. */
const refreshSchema = z.object({
  refreshToken: z.string().min(16),
});

/** schema ورودی logout-all (نیازمند access token). */
const logoutAllSchema = z.object({
  userId: z.string().min(1),
});

/** وابستگی‌های تزریق‌شونده به routeهای identity. */
export interface IdentityRoutesDeps {
  otpRepository: OtpRepository;
  userRepository: UserRepository;
  sessionRepository: SessionRepository;
  smsProvider: SmsProvider;
  clock: Clock;
  idGenerator: IdGenerator;
  otpSecret: string;
  jwtSecret: string;
}

/** ثبت routeهای identity روی instance. */
export function registerIdentityRoutes(
  app: FastifyInstance,
  deps: IdentityRoutesDeps,
): void {
  // POST /auth/otp/request — ارسال کد یک‌بارمصرف.
  app.post('/auth/otp/request', {
    // rate limit سطح HTTP علاوه بر محدودیت دامنه‌ای (۳ در ۱۰ دقیقه).
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    async handler(request, reply) {
      const body = requestOtpSchema.parse(request.body);
      const result = await requestOtp(
        {
          otpRepository: deps.otpRepository,
          smsProvider: deps.smsProvider,
          clock: deps.clock,
          idGenerator: deps.idGenerator,
          otpSecret: deps.otpSecret,
        },
        { phone: body.phone },
      );
      return reply.status(200).send({
        phone: result.phone,
        expiresInSec: result.expiresInSec,
      });
    },
  });

  // POST /auth/otp/verify — تأیید کد و صدور توکن‌ها.
  app.post('/auth/otp/verify', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    async handler(request, reply) {
      const body = verifyOtpSchema.parse(request.body);
      const result = await verifyOtp(
        {
          otpRepository: deps.otpRepository,
          userRepository: deps.userRepository,
          sessionRepository: deps.sessionRepository,
          clock: deps.clock,
          idGenerator: deps.idGenerator,
          otpSecret: deps.otpSecret,
          jwtSecret: deps.jwtSecret,
        },
        {
          phone: body.phone,
          code: body.code,
          userAgent: request.headers['user-agent'] ?? null,
          ip: request.ip,
        },
      );
      return reply.status(200).send({
        userId: result.userId,
        isNewUser: result.isNewUser,
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt.toISOString(),
        refreshToken: result.refreshToken,
        refreshTokenExpiresAt: result.refreshTokenExpiresAt.toISOString(),
      });
    },
  });

  // POST /auth/refresh — تمدید نشست با rotation.
  app.post('/auth/refresh', {
    async handler(request, reply) {
      const body = refreshSchema.parse(request.body);
      const result = await refreshSession(
        {
          sessionRepository: deps.sessionRepository,
          userRepository: deps.userRepository,
          clock: deps.clock,
          idGenerator: deps.idGenerator,
          jwtSecret: deps.jwtSecret,
        },
        { refreshToken: body.refreshToken },
      );
      return reply.status(200).send({
        userId: result.userId,
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt.toISOString(),
        refreshToken: result.refreshToken,
        refreshTokenExpiresAt: result.refreshTokenExpiresAt.toISOString(),
      });
    },
  });

  // POST /auth/logout — خروج از نشست جاری.
  app.post('/auth/logout', {
    async handler(request, reply) {
      const body = refreshSchema.parse(request.body);
      const result = await logout(
        { sessionRepository: deps.sessionRepository, clock: deps.clock },
        { refreshToken: body.refreshToken },
      );
      return reply.status(200).send({ revoked: result.revoked });
    },
  });

  // POST /auth/logout-all — خروج از همه نشست‌های کاربر.
  app.post('/auth/logout-all', {
    async handler(request, reply) {
      const body = logoutAllSchema.parse(request.body);
      const result = await logoutAll(
        { sessionRepository: deps.sessionRepository, clock: deps.clock },
        { userId: body.userId },
      );
      return reply.status(200).send({ revokedCount: result.revokedCount });
    },
  });
}
