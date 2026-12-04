/**
 * Inventory context — تست‌های واحد با repositoryهای in-memory (بدون PostgreSQL).
 */

import { describe, it, expect } from 'vitest';

import {
  InMemoryLocationRepository,
  InMemoryLotRepository,
  InMemoryReservationRepository,
  InMemoryStockMovementRepository,
  InMemoryWarehouseRepository,
} from './infrastructure/in-memory.repositories.js';
import { createWarehouseUseCase } from './application/create-warehouse.js';
import { createLocationUseCase } from './application/create-location.js';
import { createLotUseCase } from './application/create-lot.js';
import { reserveStock } from './application/reserve-stock.js';
import { releaseReservationUseCase } from './application/release-reservation.js';
import { consumeReservationUseCase } from './application/consume-reservation.js';
import { postStockMovement } from './application/post-stock-movement.js';
import { reverseStockMovement } from './application/reverse-stock-movement.js';
import { transferStock } from './application/transfer-stock.js';
import { listStockMovements } from './application/list-stock-movements.js';
import { getStockLevel } from './application/stock-level.js';
import { AlreadyReversedError, InsufficientStockError } from './domain/errors.js';
import type { Clock, IdGenerator } from './application/ports.js';

const ORG_A = '11111111-1111-4111-8111-111111111111';


function sequentialIds(): IdGenerator {
  let counter = 0;
  return { generate: () => `id-${++counter}` };
}

const fixedClock: Clock = { now: () => new Date('2026-01-01T00:00:00.000Z') };

async function seedLot(weightG = '10') {
  const warehouseRepository = new InMemoryWarehouseRepository();
  const locationRepository = new InMemoryLocationRepository();
  const lotRepository = new InMemoryLotRepository();
  const reservationRepository = new InMemoryReservationRepository();
  const stockMovementRepository = new InMemoryStockMovementRepository();
  const idGenerator = sequentialIds();

  const deps = {
    warehouseRepository,
    locationRepository,
    lotRepository,
    reservationRepository,
    stockMovementRepository,
    idGenerator,
    clock: fixedClock,
  };

  const warehouse = await createWarehouseUseCase(deps, {
    organizationId: ORG_A,
    code: 'W1',
    name: 'انبار مرکزی',
  });
  const location = await createLocationUseCase(deps, {
    organizationId: ORG_A,
    warehouseId: warehouse.id,
    code: 'L1',
    name: 'قفسه ۱',
  });
  const lot = await createLotUseCase(deps, {
    organizationId: ORG_A,
    locationId: location.id,
    skuId: 'sku-1',
    weightG,
    fineness: 750,
  });

  return { deps, warehouse, location, lot };
}

describe('Inventory — ساخت انبار/موقعیت/لات', () => {
  it('انبار، موقعیت و لات می‌سازد', async () => {
    const { warehouse, location, lot } = await seedLot('10');
    expect(warehouse.code).toBe('W1');
    expect(location.warehouseId).toBe(warehouse.id);
    expect(lot.weightG).toBe('10');
    expect(lot.fineness).toBe(750);
  });

  it('لات بدون sku/metalAccount رد می‌شود', async () => {
    const { deps } = await seedLot('10');
    await expect(
      createLotUseCase(deps, {
        organizationId: ORG_A,
        locationId: 'loc-x',
        weightG: '1',
        fineness: 750,
      }),
    ).rejects.toThrow();
  });
});

describe('Inventory — رزرو/آزادسازی/مصرف', () => {
  it('رزرو، آزادسازی و مصرف', async () => {
    const { deps, lot } = await seedLot('10');

    const reservation = await reserveStock(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      weightG: '3',
      referenceType: 'sales_order',
      referenceId: 'SO-1',
    });
    expect(reservation.status).toBe('active');

    const level = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    expect(level.physicalWeightG).toBe('10');
    expect(level.reservedWeightG).toBe('3');
    expect(level.availableWeightG).toBe('7');

    const released = await releaseReservationUseCase(
      { reservationRepository: deps.reservationRepository },
      { organizationId: ORG_A, reservationId: reservation.id },
    );
    expect(released.status).toBe('released');

    const second = await reserveStock(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      weightG: '2',
      referenceType: 'manual',
      referenceId: 'M-1',
    });
    const consumed = await consumeReservationUseCase(deps, {
      organizationId: ORG_A,
      reservationId: second.id,
      postedBy: 'tester',
    });
    expect(consumed.reservation.status).toBe('consumed');

    const after = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    expect(after.physicalWeightG).toBe('8');
    expect(after.reservedWeightG).toBe('0');
    expect(after.availableWeightG).toBe('8');
  });
});

describe('Inventory — حرکات موجودی', () => {
  it('حرکت با موجودی کافی ثبت می‌شود', async () => {
    const { deps, lot } = await seedLot('10');
    const movement = await postStockMovement(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      direction: 'out',
      weightG: '4',
      reason: 'issue',
      referenceType: 'sales_order',
      referenceId: 'SO-9',
      postedBy: 'tester',
    });
    expect(movement.direction).toBe('out');
    const level = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    expect(level.physicalWeightG).toBe('6');
  });

  it('موجودی منفی block می‌شود (InsufficientStockError)', async () => {
    const { deps, lot } = await seedLot('10');
    await expect(
      postStockMovement(deps, {
        organizationId: ORG_A,
        lotId: lot.id,
        direction: 'out',
        weightG: '10.000001',
        reason: 'issue',
        referenceType: 'manual',
        referenceId: 'X-1',
        postedBy: 'tester',
      }),
    ).rejects.toBeInstanceOf(InsufficientStockError);

    const level = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    expect(level.physicalWeightG).toBe('10');
  });
});

describe('Inventory — انتقال و معکوس', () => {
  it('انتقال موجودی بین دو لات', async () => {
    const { deps, lot } = await seedLot('10');
    const target = await createLotUseCase(deps, {
      organizationId: ORG_A,
      locationId: lot.locationId,
      metalAccountId: 'ma-1',
      weightG: '5',
      fineness: 900,
    });

    await transferStock(deps, {
      organizationId: ORG_A,
      fromLotId: lot.id,
      toLotId: target.id,
      weightG: '2',
      referenceType: 'transfer',
      referenceId: 'TR-1',
      postedBy: 'tester',
    });

    const fromLevel = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    const toLevel = await getStockLevel(deps, { organizationId: ORG_A, lotId: target.id });
    expect(fromLevel.physicalWeightG).toBe('8');
    expect(toLevel.physicalWeightG).toBe('7');
    const movements = await listStockMovements(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
    });
    expect(movements).toHaveLength(1);
    expect(movements[0]?.reason).toBe('transfer');
  });

  it('معکوس موجودی را به قبل برمی‌گرداند', async () => {
    const { deps, lot } = await seedLot('10');
    const original = await postStockMovement(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      direction: 'out',
      weightG: '4',
      reason: 'issue',
      referenceType: 'manual',
      referenceId: 'M-2',
      postedBy: 'tester',
    });
    const reversed = await reverseStockMovement(deps, {
      organizationId: ORG_A,
      movementId: original.id,
      postedBy: 'tester',
    });
    expect(reversed.direction).toBe('in');
    expect(reversed.reversalOfId).toBe(original.id);
    const level = await getStockLevel(deps, { organizationId: ORG_A, lotId: lot.id });
    expect(level.physicalWeightG).toBe('10');
  });

  it('معکوس idempotent است (AlreadyReversedError)', async () => {
    const { deps, lot } = await seedLot('10');
    const original = await postStockMovement(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      direction: 'in',
      weightG: '1',
      reason: 'return',
      referenceType: 'manual',
      referenceId: 'M-3',
      postedBy: 'tester',
    });
    await reverseStockMovement(deps, {
      organizationId: ORG_A,
      movementId: original.id,
      postedBy: 'tester',
    });
    await expect(
      reverseStockMovement(deps, {
        organizationId: ORG_A,
        movementId: original.id,
        postedBy: 'tester',
      }),
    ).rejects.toBeInstanceOf(AlreadyReversedError);
  });

  it('دفتر append-only است', async () => {
    const { deps, lot } = await seedLot('10');
    await postStockMovement(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      direction: 'in',
      weightG: '1',
      reason: 'return',
      referenceType: 'manual',
      referenceId: 'M-4',
      postedBy: 'tester',
    });
    await postStockMovement(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
      direction: 'out',
      weightG: '1',
      reason: 'issue',
      referenceType: 'manual',
      referenceId: 'M-5',
      postedBy: 'tester',
    });
    const movements = await listStockMovements(deps, {
      organizationId: ORG_A,
      lotId: lot.id,
    });
    expect(movements).toHaveLength(2);
    expect(Object.keys(deps.stockMovementRepository)).toEqual([
      'append',
      'findById',
      'listByLot',
      'listReversalsOf',
    ]);
  });
});
