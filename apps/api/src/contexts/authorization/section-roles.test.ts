import { describe, expect, it } from 'vitest';
import {
  GUILD_SECTIONS,
  GUILD_SECTION_IDS,
  PLAN_FEATURE_KEYS,
  isKnownPermission,
  isKnownPlanFeature,
  sectionById,
} from './domain/section-roles.js';
import { DEFAULT_PLANS } from '../../scripts/seed-plans.js';
import { PERMISSIONS_MATRIX, hasAuthorization } from './domain/permissions.js';

const WRITE_PERMISSIONS = new Set(
  GUILD_SECTIONS.flatMap((s) => s.writePermissions as string[]),
);

describe('ماتریس بخش × نقش × قابلیت پلن (BIZ-10)', () => {
  it('هر هفت بخش حاضرند و شناسه‌ها یکتا هستند', () => {
    expect(GUILD_SECTION_IDS.length).toBe(7);
    expect(GUILD_SECTIONS.map((s) => s.id).sort()).toEqual([...GUILD_SECTION_IDS].sort());
    expect(new Set(GUILD_SECTIONS.map((s) => s.id)).size).toBe(7);
  });

  it('همه مجوزهای ماتریس بخش‌ها در فهرست مجوزهای API شناخته‌شده‌اند', () => {
    for (const section of GUILD_SECTIONS) {
      for (const p of [...section.readPermissions, ...section.writePermissions]) {
        expect(isKnownPermission(p), `${section.id}: ${p}`).toBe(true);
      }
    }
  });

  it('قابلیت‌های پلن هر بخش با کلیدهای مجاز و seed پلن‌ها هم‌خوان است', () => {
    const seeded = new Set(DEFAULT_PLANS.flatMap((p) => p.features as string[]));
    for (const key of PLAN_FEATURE_KEYS) {
      expect(seeded.has(key), `seed: ${key}`).toBe(true);
      expect(isKnownPlanFeature(key)).toBe(true);
    }
    for (const section of GUILD_SECTIONS) {
      for (const f of section.planFeatures) {
        expect(isKnownPlanFeature(f), `${section.id}: ${f}`).toBe(true);
      }
    }
  });

  it('role × section: owner/admin همه مجوزهای بخش‌ها را دارند و viewer هیچ نوشتنی ندارد', () => {
    for (const section of GUILD_SECTIONS) {
      for (const p of [...section.readPermissions, ...section.writePermissions]) {
        expect(hasAuthorization('owner', p), `owner ${section.id} ${p}`).toBe(true);
        expect(hasAuthorization('admin', p), `admin ${section.id} ${p}`).toBe(true);
      }
    }
    for (const p of WRITE_PERMISSIONS) {
      expect(hasAuthorization('viewer', p as Parameters<typeof hasAuthorization>[1])).toBe(false);
    }
    // هر نقش عضویت حداقل خواندن یکی از بخش‌های صنفی را دارد
    const roles = Object.keys(PERMISSIONS_MATRIX) as (keyof typeof PERMISSIONS_MATRIX)[];
    for (const role of roles) {
      if (role === 'owner' || role === 'admin') continue;
      const readsAny = GUILD_SECTIONS.filter((s) => s.authModel === 'jwt-membership').some((s) =>
        s.readPermissions.some((p) => hasAuthorization(role, p)),
      );
      expect(readsAny, role).toBe(true);
    }
  });

  it('بخش‌ها با sectionById قابل واکشی‌اند و بخش ناشناخته خطا می‌دهد', () => {
    expect(sectionById('retailer').app).toBe('retailer-web');
    expect(sectionById('platform-admin').authModel).toBe('platform-key');
    expect(sectionById('consumer').writePermissions).toEqual([]);
    expect(() => sectionById('unknown' as never)).toThrow();
  });
});
