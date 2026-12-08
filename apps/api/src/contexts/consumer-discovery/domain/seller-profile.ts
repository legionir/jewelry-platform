/**
 * Consumer-discovery — پروفایل عمومی فروشنده.
 * فقط فیلدهای عمومی؛ هیچ داده مالی/داخلی اینجا نیست.
 */
import { InvalidSellerProfileError } from './errors.js';

export interface SellerProfile {
  readonly organizationId: string;
  displayName: string;
  city: string;
  bio: string;
  capabilities: string[];
  /** تایید هویت فقط توسط مدیر پلتفرم (فاز بعد)؛ پیش‌فرض false. */
  verified: boolean;
  updatedAt: Date;
}

export const MAX_CAPABILITIES = 10;

export function normalizeCapability(raw: string): string {
  return raw.trim().toLowerCase();
}

export function createSellerProfile(input: {
  organizationId: string; displayName: string; city: string;
  bio?: string | undefined; capabilities?: string[] | undefined; now: Date;
}): SellerProfile {
  const displayName = input.displayName.trim();
  const city = input.city.trim();
  const bio = (input.bio ?? '').trim();
  if (displayName.length < 2 || displayName.length > 100) {
    throw new InvalidSellerProfileError('نام نمایشی باید بین ۲ تا ۱۰۰ نویسه باشد.');
  }
  if (city.length < 2 || city.length > 60) {
    throw new InvalidSellerProfileError('شهر باید بین ۲ تا ۶۰ نویسه باشد.');
  }
  if (bio.length > 1000) {
    throw new InvalidSellerProfileError('معرفی حداکثر ۱۰۰۰ نویسه است.');
  }
  const seen = new Set<string>();
  const capabilities: string[] = [];
  for (const raw of input.capabilities ?? []) {
    const c = normalizeCapability(raw);
    if (c.length < 2 || c.length > 40) {
      throw new InvalidSellerProfileError('قابلیت نامعتبر: ' + raw);
    }
    if (seen.has(c)) continue;
    seen.add(c);
    capabilities.push(c);
  }
  if (capabilities.length > MAX_CAPABILITIES) {
    throw new InvalidSellerProfileError('حداکثر ۱۰ قابلیت مجاز است.');
  }
  return {
    organizationId: input.organizationId, displayName, city, bio,
    capabilities, verified: false, updatedAt: input.now,
  };
}

export function matchesSeller(profile: SellerProfile, term: string): boolean {
  if (term.length === 0) return true;
  const hay = (profile.displayName + ' ' + profile.city + ' ' + profile.capabilities.join(' ')).toLowerCase();
  return hay.includes(term);
}
