/**
 * Gold Ledger context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند. دفتر حرکات append-only است:
 * فقط append و خواندن وجود دارد.
 */

import type { MetalAccount } from '../domain/metal-account.js';
import type { MetalMovement } from '../domain/movement.js';
import type {
  MetalAccountRepository,
  MetalMovementRepository,
} from '../application/ports.js';

/** repository in-memory حساب‌های فلز. */
export class InMemoryMetalAccountRepository implements MetalAccountRepository {
  private readonly accounts = new Map<string, MetalAccount>();

  async create(account: MetalAccount): Promise<MetalAccount> {
    this.accounts.set(account.id, account);
    return account;
  }

  async findById(_organizationId: string, id: string): Promise<MetalAccount | null> {
    const account = this.accounts.get(id);
    return account ?? null;
  }

  async findByCode(organizationId: string, code: string): Promise<MetalAccount | null> {
    for (const account of this.accounts.values()) {
      if (account.organizationId === organizationId && account.code === code) {
        return account;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string): Promise<MetalAccount[]> {
    return [...this.accounts.values()]
      .filter((account) => account.organizationId === organizationId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}

/** repository in-memory دفتر حرکات فلز — append-only. */
export class InMemoryMetalMovementRepository implements MetalMovementRepository {
  // دفتر append-only: ردیف‌ها در آرایه نگه داشته می‌شوند تا شناسهٔ تکراری
  // (مثلاً دو IdGenerator مستقل در تست‌ها) ردیف موجود را بازنویسی نکند.
  private readonly movements: MetalMovement[] = [];

  // متدها به‌صورت own property تعریف می‌شوند تا آزمون append-only
  // (فقط append و خواندن‌ها) سطح عمومی repository را ببیند.
  append = (movement: MetalMovement): Promise<MetalMovement> => {
    this.movements.push(movement);
    return Promise.resolve(movement);
  };

  findById = (organizationId: string, id: string): Promise<MetalMovement | null> => {
    const movement = this.movements.find(
      (entry) => entry.organizationId === organizationId && entry.id === id,
    );
    return Promise.resolve(movement ?? null);
  };

  listByAccount = (organizationId: string, accountId: string): Promise<MetalMovement[]> => {
    const movements = this.movements
      .filter((movement) => movement.organizationId === organizationId && movement.accountId === accountId)
      .sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime());
    return Promise.resolve(movements);
  };

  findReversalOf = (organizationId: string, movementId: string): Promise<MetalMovement | null> => {
    const reversal = this.movements.find(
      (movement) => movement.organizationId === organizationId && movement.reversalOfId === movementId,
    );
    return Promise.resolve(reversal ?? null);
  };
}
