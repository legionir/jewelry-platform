/**
 * Identity context — entity کاربر.
 *
 * کاربر در سطح پلتفرم (نه سازمان) تعریف می‌شود و با شماره موبایل شناسایی
 * می‌شود. وضعیت‌های دامنه عبارت‌اند از: فعال، مسدود، حذف‌شده.
 */

/** وضعیت چرخه حیات کاربر در سطح دامنه. */
export const UserStatus = {
  Active: 'active',
  Blocked: 'blocked',
  Deleted: 'deleted',
} as const;

export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

/** entity کاربر. */
export interface User {
  readonly id: string;
  /** شماره موبایل نرمال‌شده (E.164 بدون علامت +). */
  readonly phone: string;
  readonly status: UserStatus;
  /** زمان تأیید شماره؛ null یعنی هنوز تأیید نشده. */
  readonly phoneVerifiedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** داده لازم برای ساخت کاربر جدید. */
export interface CreateUserInput {
  id: string;
  phone: string;
  /** وضعیت اولیه؛ پیش‌فرض فعال (شماره با OTP تأیید شده است). */
  status?: UserStatus;
  phoneVerifiedAt?: Date | null;
  createdAt?: Date;
}

/**
 * ساخت نمونه کاربر با مقادیر پیش‌فرض منطقی.
 * این تابع هیچ اعتبارسنجی سنگینی انجام نمی‌دهد؛ نرمال‌سازی شماره در لایه
 * application (قبل از رسیدن به اینجا) انجام می‌شود.
 */
export function createUser(input: CreateUserInput): User {
  const now = input.createdAt ?? new Date();
  return {
    id: input.id,
    phone: input.phone,
    status: input.status ?? UserStatus.Active,
    phoneVerifiedAt: input.phoneVerifiedAt ?? now,
    createdAt: now,
    updatedAt: now,
  };
}

/** آیا کاربر می‌تواند وارد شود؟ (غیرحذف‌شده و غیرمسدود) */
export function isLoginAllowed(user: Pick<User, 'status'>): boolean {
  return user.status === UserStatus.Active;
}
