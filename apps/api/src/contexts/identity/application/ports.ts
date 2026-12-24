/**
 * Identity context — پورت‌های خروجی (interfaceهایی که application به آن‌ها وابسته است).
 *
 * لایه application هیچ وابستگی مستقیمی به Kysely یا Fastify ندارد؛
 * پیاده‌سازی این پورت‌ها در لایه infrastructure ارائه می‌شود و در تست‌ها
 * با نسخه in-memory جایگزین می‌شود.
 */

import type { User, UserStatus } from '../domain/user.js';
import type { Session } from '../domain/session.js';

/** پورت دسترسی به کاربران. */
export interface UserRepository {
  findByPhone(phone: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(input: { id: string; phone: string; phoneVerifiedAt: Date }): Promise<User>;
  updateStatus(id: string, status: UserStatus): Promise<User | null>;
  anonymize(id: string, replacementPhone: string, now: Date): Promise<User | null>;
}

/** Atomic account erasure workflow (identity + sessions + credentials + memberships). */
export interface AccountDeletionRepository {
  deleteAndAnonymize(userId: string, now: Date): Promise<'deleted' | 'already_deleted' | 'not_found'>;
}

/** رکورد challenge یک‌بارمصرف در لایه application. */
export interface OtpChallenge {
  readonly id: string;
  readonly phone: string;
  readonly codeHash: string;
  readonly purpose: string;
  readonly expiresAt: Date;
  readonly consumedAt: Date | null;
  readonly attempts: number;
  readonly createdAt: Date;
}

/** پورت دسترسی به challengeهای یک‌بارمصرف. */
export interface OtpRepository {
  create(input: {
    id: string;
    phone: string;
    codeHash: string;
    purpose: string;
    expiresAt: Date;
    createdAt: Date;
  }): Promise<OtpChallenge>;
  /** فعال‌ترین challenge مصرف‌نشده و منقضی‌نشده برای شماره. */
  findActive(phone: string, purpose: string, now: Date): Promise<OtpChallenge | null>;
  /** مصرف کردن challenge (idempotent). */
  consume(id: string, now: Date): Promise<void>;
  /** افزایش شمارنده تلاش. */
  incrementAttempts(id: string): Promise<number>;
  /** تعداد challengeهای صادرشده برای شماره در بازه زمانی (برای rate limit). */
  countRecent(phone: string, purpose: string, since: Date): Promise<number>;
  /** حذف یک challenge (برای rollback وقتی ارسال پیامک شکست خورد). */
  deleteById(id: string): Promise<void>;
  deleteForPhone(phone: string): Promise<void>;
}

/** پورت دسترسی به نشست‌ها. */
export interface SessionRepository {
  create(session: Session): Promise<Session>;
  findByRefreshHash(refreshTokenHash: string): Promise<Session | null>;
  /** revoke نشست قدیمی و درج نشست جدید در یک عملیات rotation. */
  rotate(input: { revokedOld: Session; next: Session }): Promise<Session>;
  revoke(id: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date): Promise<number>;
}

/** پورت ارسال پیامک. */
export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<void>;
}

/** پورت تولید شناسه یکتا (برای تست‌پذیری). */
export interface IdGenerator {
  generate(): string;
}

/** پورت زمان (برای تست‌پذیری). */
export interface Clock {
  now(): Date;
}

/** پیاده‌سازی پیش‌فرض زمان واقعی. */
export const systemClock: Clock = { now: () => new Date() };

/** پیاده‌سازی پیش‌فرض تولید شناسه با crypto.randomUUID. */
export const uuidGenerator: IdGenerator = {
  generate: () => crypto.randomUUID(),
};
