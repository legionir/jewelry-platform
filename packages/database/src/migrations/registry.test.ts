import { describe, expect, it } from 'vitest';
import { migrations } from './index.ts';

describe('migration registry — سلامت فهرست و ترتیب (1.1)', () => {
  it('نام‌ها یکتا و به ترتیب صعودی عددی هستند', () => {
    const names = migrations.map((migration) => migration.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(names);
    for (const name of names) {
      expect(name).toMatch(/^\d{3}_[a-z0-9_]+$/);
    }
  });

  it('همهٔ migrationها تابع up قابل اجرا دارند و پوشش تا آخرین نسخه 050 است', () => {
    expect(migrations.length).toBeGreaterThanOrEqual(48);
    for (const migration of migrations) {
      expect(typeof migration.up).toBe('function');
    }
    expect(migrations.at(-1)?.name).toBe('050_reconciliation_single_adjustment');
  });
});
