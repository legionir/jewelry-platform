import { describe, expect, it } from 'vitest';
import { InMemoryPlanRepository } from '../infrastructure/in-memory.repositories.js';
import { DEFAULT_PLANS, seedDefaultPlans } from './seed-default-plans.js';

describe('seedDefaultPlans — idempotency seed پلن‌ها (7.9)', () => {
  it('اجرای اول هر سه پلن را می‌سازد و اجرای دوم هیچ‌چیز را تغییر نمی‌دهد', async () => {
    const repo = new InMemoryPlanRepository();
    const first = await seedDefaultPlans(repo);
    expect(first.created).toEqual(['starter', 'pro', 'enterprise']);
    expect(first.skipped).toEqual([]);
    const starterBefore = await repo.findByCode('starter');
    expect(starterBefore?.priceRial).toBe(2_900_000);

    const second = await seedDefaultPlans(repo);
    expect(second.created).toEqual([]);
    expect(second.skipped).toEqual(['starter', 'pro', 'enterprise']);
    const all = await repo.list();
    expect(all).toHaveLength(DEFAULT_PLANS.length);
    const starterAfter = await repo.findByCode('starter');
    expect(starterAfter?.id).toBe(starterBefore?.id);
    expect(starterAfter?.priceRial).toBe(starterBefore?.priceRial);
  });

  it('پلن موجود با قیمت دست‌خوردهٔ ادمین بازنویسی نمی‌شود', async () => {
    const repo = new InMemoryPlanRepository();
    await seedDefaultPlans(repo);
    const pro = await repo.findByCode('pro');
    expect(pro).not.toBeNull();
    await repo.update({ ...pro!, priceRial: 9_900_000 });
    const result = await seedDefaultPlans(repo);
    expect(result.skipped).toContain('pro');
    expect((await repo.findByCode('pro'))?.priceRial).toBe(9_900_000);
    expect(await repo.list()).toHaveLength(DEFAULT_PLANS.length);
  });
});
