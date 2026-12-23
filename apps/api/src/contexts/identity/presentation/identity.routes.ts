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
import { deleteAccountUseCase } from '../application/delete-account.js';
import { issueCredentialUseCase, revokeCredentialUseCase, rotateCredentialUseCase, verifyCredentialUseCase } from '../application/credentials.js';
import type { CredentialRepository } from '../application/credentials.js';
import { CredentialType, CredentialUserRequiredError } from '../domain/credential.js';
import type {
  Clock,
  IdGenerator,
  OtpRepository,
  SessionRepository,
  SmsProvider,
  UserRepository,
  AccountDeletionRepository,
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
  credentialRepository?: CredentialRepository;
  accountDeletionRepository?: AccountDeletionRepository;
  clock: Clock;
  idGenerator: IdGenerator;
  otpSecret: string;
  jwtSecret: string;
  /**
   * فقط در dev/test: کد OTP در پاسخ /auth/otp/request برگردانده می‌شود.
   * در production باید false/undefined باشد.
   */
  exposeDevCode?: boolean;
  /** برای کاربر تازه: ساخت سازمان شخصی + عضویت owner. */
  provisionNewUser?: (input: { userId: string; phone: string }) => Promise<void>;
}

/** ثبت routeهای identity روی instance. */
/** schema صدور اعتبار. */
const credentialIssueSchema = z.object({
  type: z.enum([CredentialType.ApiKey, CredentialType.Device, CredentialType.Service]),
  label: z.string().max(120).nullable().optional(),
});

/** schema بررسی اعتبار. */
const credentialVerifySchema = z.object({
  id: z.string().min(1),
  secret: z.string().min(16),
});

/** شناسه کاربر جاری از هدر موقت x-user-id (تا auth guard کامل). */
/** مخزن اعتبار (سازگاری با تست‌های قدیمی بدون وابستگی). */
import { InMemoryCredentialRepository } from '../infrastructure/credential.repository.js';

/** مخزن اعتبار با fallback سازگار با تست‌های قدیمی. */
function credentialRepoOf(deps: { credentialRepository?: CredentialRepository }): CredentialRepository {
  if (deps.credentialRepository === undefined) {
    deps.credentialRepository = new InMemoryCredentialRepository();
  }
  return deps.credentialRepository;
}

function userIdOf(request: {
  user?: { id: string } | null;
  headers: Record<string, unknown>;
}): string {
  const h =
    request.user !== undefined
      ? (request.user?.id ?? '')
      : request.headers['x-user-id'];
  if (typeof h !== 'string' || h.length === 0) {
    throw new CredentialUserRequiredError();
  }
  return h;
}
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
          ...(deps.exposeDevCode === true ? { exposeDevCode: true } : {}),
        },
        { phone: body.phone },
      );
      return reply.status(200).send({
        phone: result.phone,
        expiresInSec: result.expiresInSec,
        ...(result.devCode !== undefined ? { devCode: result.devCode } : {}),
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
          ...(deps.provisionNewUser !== undefined ? { provisionNewUser: deps.provisionNewUser } : {}),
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


  // POST /auth/credentials — صدور اعتبار API (secret خام فقط همین‌جا برمی‌گردد).
  app.post('/auth/credentials', {
    async handler(request, reply) {
      const body = credentialIssueSchema.parse(request.body);
      const caller = userIdOf(request);
      const result = await issueCredentialUseCase(
        { credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator },
        { userId: caller, type: body.type, label: body.label ?? null },
      );
      return reply.status(201).send({ id: result.credential.id, secret: result.secret });
    },
  });

  // POST /auth/credentials/verify — بررسی اعتبار یک secret.
  app.post('/auth/credentials/verify', {
    async handler(request, reply) {
      const body = credentialVerifySchema.parse(request.body);
      const result = await verifyCredentialUseCase(
        { credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator },
        { id: body.id, secret: body.secret },
      );
      return reply.status(200).send(result);
    },
  });

  // DELETE /auth/credentials/:id — باطل‌سازی اعتبار خود.
  app.delete('/auth/credentials/:id', {
    async handler(request, reply) {
      const { id } = request.params as { id: string };
      const caller = userIdOf(request);
      const credential = await revokeCredentialUseCase(
        { credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator },
        { id, userId: caller, reason: 'user-revoked' },
      );
      return reply.status(200).send({ id: credential.id, revokedAt: credential.revokedAt });
    },
  });

    // POST /auth/credentials/:id/rotate — چرخش secret اعتبار خود.
  app.post('/auth/credentials/:id/rotate', {
    async handler(request, reply) {
      const { id } = request.params as { id: string };
      const caller = userIdOf(request);
      const result = await rotateCredentialUseCase(
        { credentialRepository: credentialRepoOf(deps), idGenerator: deps.idGenerator },
        { id, userId: caller },
      );
      return reply.status(200).send({ id: result.credential.id, secret: result.secret });
    },
  });
  // DELETE /auth/account — حذف و ناشناس‌سازی حساب خود کاربر.
  app.delete('/auth/account', {
    async handler(request, reply) {
      const userId = request.user?.id;
      if (!userId) {
        return reply.status(401).send({ error: { code: 'UNAUTHENTICATED', message: 'ورود الزامی است.' } });
      }
      if (!deps.accountDeletionRepository) {
        return reply.status(503).send({ error: { code: 'ACCOUNT_DELETION_UNAVAILABLE', message: 'حذف حساب فعلاً در دسترس نیست.' } });
      }
      const result = await deleteAccountUseCase(
        { repository: deps.accountDeletionRepository, clock: deps.clock },
        { userId },
      );
      if (result === 'not_found') {
        return reply.status(404).send({ error: { code: 'USER_NOT_FOUND', message: 'حساب پیدا نشد.' } });
      }
      return reply.status(204).send();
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
