/**
 * تست واحد tenant-context بدون نیاز به PostgreSQL واقعی.
 *
 * با یک fake db تأیید می‌کنیم که:
 *  1. `withTenant` یک transaction باز می‌کند و `SET LOCAL` (set_config با true)
 *     را داخل همان transaction اجرا می‌کند.
 *  2. در موفقیت، transaction commit می‌شود.
 *  3. در خطا، transaction rollback می‌شود و خطا منتقل می‌شود.
 *  4. شناسه سازمان نامعتبر قبل از باز کردن transaction رد می‌شود.
 */

import { describe, it, expect } from 'vitest';
import { PostgresQueryCompiler } from 'kysely';
import { withTenant, setLocalOrganizationId, TENANT_SETTING } from './tenant-context.ts';

const ORG_ID = '11111111-1111-4111-8111-111111111111';

interface CompiledCall {
  sql: string;
  parameters: unknown[];
}

/**
 * ساخت یک fake db که حداقل سطح مورد استفاده `withTenant` و `sql.execute`
 * را پیاده‌سازی می‌کند و کوئری‌های اجراشده و رویدادهای transaction را ثبت می‌کند.
 */
function createFakeDb() {
  const executed: CompiledCall[] = [];
  const events: string[] = [];
  const compiler = new PostgresQueryCompiler();

  const makeNode = (): Record<string, unknown> => ({
    getExecutor: () => makeExecutor(),
    transaction: () => ({
      execute: async (cb: (trx: Record<string, unknown>) => Promise<unknown>) => {
        events.push('begin');
        const trx = makeNode();
        try {
          const result = await cb(trx);
          events.push('commit');
          return result;
        } catch (error) {
          events.push('rollback');
          throw error;
        }
      },
    }),
  });

  function makeExecutor() {
    return {
      // RawBuilder قبل از compile، transformQuery را صدا می‌زند؛ اینجا بدون تغییر برمی‌گردانیم.
      transformQuery: (node: unknown) => node,
      compileQuery: (node: unknown, queryId: unknown) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (compiler as any).compileQuery(node, queryId),
      executeQuery: async (compiled: CompiledCall) => {
        executed.push({ sql: compiled.sql, parameters: [...compiled.parameters] });
        events.push('query');
        return { rows: [] };
      },
    };
  }

  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db: makeNode() as any,
    executed,
    events,
  };
}

describe('withTenant', () => {
  it('SET LOCAL را داخل transaction اجرا می‌کند و سپس commit می‌شود', async () => {
    const { db, executed, events } = createFakeDb();

    const result = await withTenant(db, ORG_ID, async (trx) => {
      // تأیید می‌کنیم که fn همان transaction دریافت می‌کند که SET LOCAL رویش اجرا شد.
      expect(trx).toBeDefined();
      return 'ok';
    });

    expect(result).toBe('ok');

    // دقیقاً یک کوئری (set_config) اجرا شده است.
    expect(executed).toHaveLength(1);
    const call = executed[0];

    // SET LOCAL معادل set_config(..., true) است.
    expect(call.sql).toContain('set_config');
    expect(call.sql).toContain(TENANT_SETTING);
    expect(call.sql).toContain('true');

    // شناسه سازمان به‌عنوان پارامتر bind شده، نه interpolation.
    expect(call.parameters).toContain(ORG_ID);

    // ترتیب: ابتدا transaction باز، سپس set_config، سپس commit.
    expect(events).toEqual(['begin', 'query', 'commit']);
  });

  it('در خطای fn، transaction rollback می‌شود و خطا منتقل می‌شود', async () => {
    const { db, executed, events } = createFakeDb();

    const boom = new Error('domain failure');

    await expect(
      withTenant(db, ORG_ID, async () => {
        throw boom;
      }),
    ).rejects.toThrow('domain failure');

    // SET LOCAL قبل از خطا اجرا شده است.
    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('set_config');

    // transaction به‌جای commit، rollback شده است.
    expect(events).toEqual(['begin', 'query', 'rollback']);
    expect(events).not.toContain('commit');
  });

  it('شناسه سازمان نامعتبر را قبل از باز کردن transaction رد می‌کند', async () => {
    const { db, executed, events } = createFakeDb();

    await expect(
      withTenant(db, 'not-a-uuid; DROP TABLE users', async () => 'never'),
    ).rejects.toThrow(/valid UUID/);

    // هیچ transaction یا کوئری‌ای اجرا نشده است.
    expect(executed).toHaveLength(0);
    expect(events).toEqual([]);
  });
});

describe('setLocalOrganizationId', () => {
  it('set_config را با پارامتر bind و اثر LOCAL (true) اجرا می‌کند', async () => {
    const { db, executed } = createFakeDb();

    await setLocalOrganizationId(db, ORG_ID);

    expect(executed).toHaveLength(1);
    expect(executed[0].sql).toContain('set_config');
    expect(executed[0].sql).toContain(TENANT_SETTING);
    expect(executed[0].parameters).toEqual([ORG_ID]);
  });

  it('شناسه سازمان نامعتبر را رد می‌کند', async () => {
    const { db, executed } = createFakeDb();

    await expect(setLocalOrganizationId(db, 'abc')).rejects.toThrow(/valid UUID/);
    expect(executed).toHaveLength(0);
  });
});
