/**
 * Keifi context — تست‌های واحد با repositoryهای in-memory.
 *
 * پوشش: قالب معامله per-tenant، جریان وزن/عیار/تحویل/تأیید، اختلاف عیار/وزن
 * به‌عنوان status مستقل، POS با decimal دقیق و snapshot نرخ، تعمیر/سفارشی.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  InMemoryTradeTemplateRepository,
  InMemoryTradeRepository,
  InMemoryDeliveryRepository,
  InMemoryPosTransactionRepository,
  InMemoryRepairOrderRepository,
} from './infrastructure/in-memory.repositories.js';
import { createTradeTemplateUseCase } from './application/create-trade-template.js';
import { createTradeUseCase } from './application/create-trade.js';
import {
  createDeliveryUseCase,
  confirmDeliveryUseCase,
} from './application/delivery-flow.js';
import { confirmTradeUseCase } from './application/confirm-trade.js';
import { createPosTransactionUseCase } from './application/pos-transactions.js';
import {
  createRepairOrderUseCase,
  transitionRepairOrderUseCase,
} from './application/repair-orders.js';
import { TradeStatus } from './domain/trade.js';
import { DeliveryStatus } from './domain/delivery.js';
import { PosTransactionType } from './domain/pos.js';
import { RepairOrderStatus } from './domain/repair.js';
import { sumMoney } from './domain/pos.js';
import type { Clock, IdGenerator } from './application/ports.js';

/** ساعت قطعی برای تست. */
function fixedClock(start = new Date('2026-01-01T00:00:00Z')): Clock {
  let current = start.getTime();
  return { now: () => new Date(current++) };
}

/** تولیدکننده شناسه قطعی برای تست. */
function sequentialIdGenerator(prefix = 'keifi-'): IdGenerator {
  let counter = 0;
  return { generate: () => `${prefix}${(counter += 1)}` };
}

const ORG = 'org-1';
const USER_A = 'user-a';
const USER_B = 'user-b';

describe('keifi — قالب معامله per-tenant', () => {
  let templateRepository: InMemoryTradeTemplateRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;

  beforeEach(() => {
    templateRepository = new InMemoryTradeTemplateRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  it('ثبت قالب معامله با فیلدهای اختصاصی', async () => {
    const result = await createTradeTemplateUseCase(
      { templateRepository, clock, idGenerator },
      {
        organizationId: ORG,
        code: 'GOLD-TRADE',
        title: 'قالب معامله طلا',
        fields: [{ name: 'batch_no', type: 'text', required: true }],
      },
    );
    expect(result.template.code).toBe('GOLD-TRADE');
    expect(result.template.organizationId).toBe(ORG);
    expect(result.template.fields).toHaveLength(1);
    expect(result.template.active).toBe(true);
  });

  it('کد قالب تکراری در همان سازمان خطا می‌دهد', async () => {
    const deps = { templateRepository, clock, idGenerator };
    const input = { organizationId: ORG, code: 'DUP', title: 'قالب' };
    await createTradeTemplateUseCase(deps, input);
    await expect(createTradeTemplateUseCase(deps, input)).rejects.toMatchObject({
      code: 'DUPLICATE_TEMPLATE_CODE',
    });
  });

  it('کد قالب یکسان در سازمان‌های مختلف مجاز است (per-tenant)', async () => {
    const deps = { templateRepository, clock, idGenerator };
    await createTradeTemplateUseCase(deps, { organizationId: 'org-1', code: 'X', title: 'الف' });
    const second = await createTradeTemplateUseCase(deps, {
      organizationId: 'org-2',
      code: 'X',
      title: 'ب',
    });
    expect(second.template.organizationId).toBe('org-2');
  });
});

describe('keifi — جریان معامله/تحویل/تأیید', () => {
  let templateRepository: InMemoryTradeTemplateRepository;
  let tradeRepository: InMemoryTradeRepository;
  let deliveryRepository: InMemoryDeliveryRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;

  beforeEach(() => {
    templateRepository = new InMemoryTradeTemplateRepository();
    tradeRepository = new InMemoryTradeRepository();
    deliveryRepository = new InMemoryDeliveryRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  async function seedTrade(): Promise<string> {
    const template = await createTradeTemplateUseCase(
      { templateRepository, clock, idGenerator },
      { organizationId: ORG, code: 'T1', title: 'قالب' },
    );
    const trade = await createTradeUseCase(
      { tradeRepository, templateRepository, clock, idGenerator },
      {
        organizationId: ORG,
        templateId: template.template.id,
        title: 'معامله طلا',
        declaredWeightG: '100.5000',
        declaredFineness: 750,
        createdByUserId: USER_A,
        counterpartyUserId: USER_B,
      },
    );
    return trade.trade.id;
  }

  it('ایجاد معامله با وزن/عیار اعلامی در وضعیت draft', async () => {
    const tradeId = await seedTrade();
    const trade = await tradeRepository.findById(tradeId);
    expect(trade?.status).toBe(TradeStatus.Draft);
    expect(trade?.declaredWeightG).toBe('100.5000');
    expect(trade?.declaredFineness).toBe(750);
  });

  it('وزن نامعتبر خطا می‌دهد', async () => {
    const template = await createTradeTemplateUseCase(
      { templateRepository, clock, idGenerator },
      { organizationId: ORG, code: 'T2', title: 'قالب' },
    );
    await expect(
      createTradeUseCase(
        { tradeRepository, templateRepository, clock, idGenerator },
        {
          organizationId: ORG,
          templateId: template.template.id,
          title: 'معامله',
          declaredWeightG: '-5',
          declaredFineness: 750,
          createdByUserId: USER_A,
        },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_WEIGHT' });
  });

  it('ثبت تحویل موجودی را تغییر نمی‌دهد (تا تأیید)', async () => {
    const tradeId = await seedTrade();
    const result = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '100.5000', fineness: 750, deliveredByUserId: USER_B },
    );
    expect(result.delivery.status).toBe(DeliveryStatus.Pending);
    const trade = await tradeRepository.findById(tradeId);
    expect(trade?.status).toBe(TradeStatus.Draft);
    expect(trade?.confirmedWeightG).toBeNull();
  });

  it('تأیید تحویل با وزن/عیار منطبق معامله را delivered می‌کند', async () => {
    const tradeId = await seedTrade();
    const created = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '100.5000', fineness: 750, deliveredByUserId: USER_B },
    );
    const confirmed = await confirmDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { deliveryId: created.delivery.id, confirmedByUserId: USER_A },
    );
    expect(confirmed.delivery.status).toBe(DeliveryStatus.Confirmed);
    expect(confirmed.tradeStatus).toBe(TradeStatus.Delivered);
    const trade = await tradeRepository.findById(tradeId);
    expect(trade?.confirmedWeightG).toBe('100.5000');
    expect(trade?.confirmedFineness).toBe(750);
  });

  it('اختلاف عیار/وزن به‌عنوان status مستقل disputed ثبت می‌شود', async () => {
    const tradeId = await seedTrade();
    const created = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '99.0000', fineness: 740, deliveredByUserId: USER_B },
    );
    const confirmed = await confirmDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { deliveryId: created.delivery.id, confirmedByUserId: USER_A },
    );
    expect(confirmed.tradeStatus).toBe(TradeStatus.Disputed);
    const trade = await tradeRepository.findById(tradeId);
    expect(trade?.status).toBe(TradeStatus.Disputed);
    expect(trade?.disputeReason).toContain('وزن');
    expect(trade?.disputeReason).toContain('عیار');
  });

  it('تأیید تحویل توسط همان ثبت‌کننده مجاز نیست', async () => {
    const tradeId = await seedTrade();
    const created = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '100.5000', fineness: 750, deliveredByUserId: USER_B },
    );
    await expect(
      confirmDeliveryUseCase(
        { deliveryRepository, tradeRepository, clock, idGenerator },
        { deliveryId: created.delivery.id, confirmedByUserId: USER_B },
      ),
    ).rejects.toMatchObject({ code: 'DELIVERY_COUNTERPARTY_REQUIRED' });
  });

  it('تأیید معامله توسط طرف مقابل پس از delivered', async () => {
    const tradeId = await seedTrade();
    const created = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '100.5000', fineness: 750, deliveredByUserId: USER_B },
    );
    await confirmDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { deliveryId: created.delivery.id, confirmedByUserId: USER_A },
    );
    const result = await confirmTradeUseCase(
      { tradeRepository },
      { tradeId, confirmedByUserId: USER_B },
    );
    expect(result.trade.status).toBe(TradeStatus.Confirmed);
  });

  it('تأیید معامله توسط ایجادکننده مجاز نیست', async () => {
    const tradeId = await seedTrade();
    const created = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { organizationId: ORG, tradeId, weightG: '100.5000', fineness: 750, deliveredByUserId: USER_B },
    );
    await confirmDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { deliveryId: created.delivery.id, confirmedByUserId: USER_A },
    );
    await expect(
      confirmTradeUseCase({ tradeRepository }, { tradeId, confirmedByUserId: USER_A }),
    ).rejects.toMatchObject({ code: 'TRADE_COUNTERPARTY_REQUIRED' });
  });

  it('تأیید معامله در وضعیت draft مجاز نیست', async () => {
    const tradeId = await seedTrade();
    await expect(
      confirmTradeUseCase({ tradeRepository }, { tradeId, confirmedByUserId: USER_B }),
    ).rejects.toMatchObject({ code: 'TRADE_NOT_CONFIRMABLE' });
  });
});

describe('keifi — POS با decimal دقیق و snapshot نرخ', () => {
  let posTransactionRepository: InMemoryPosTransactionRepository;
  let tradeRepository: InMemoryTradeRepository;
  let templateRepository: InMemoryTradeTemplateRepository;
  let deliveryRepository: InMemoryDeliveryRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;

  beforeEach(() => {
    posTransactionRepository = new InMemoryPosTransactionRepository();
    tradeRepository = new InMemoryTradeRepository();
    templateRepository = new InMemoryTradeTemplateRepository();
    deliveryRepository = new InMemoryDeliveryRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  it('جمع مبالغ با decimal دقیق (بدون خطای float)', () => {
    expect(sumMoney(['0.10', '0.20'])).toBe('0.30');
    expect(sumMoney(['1.99', '2.01'])).toBe('4.00');
    expect(sumMoney(['100', '250.50'])).toBe('350.50');
  });

  it('ثبت فروش با snapshot نرخ', async () => {
    const result = await createPosTransactionUseCase(
      {
        posTransactionRepository,
        tradeRepository,
        clock,
        idGenerator,
      },
      {
        organizationId: ORG,
        type: PosTransactionType.Sale,
        totalAmount: '12500000.50',
        rateSnapshot: '7450000',
        items: [
          { skuId: 'sku-1', weightG: '10.5000', fineness: 750, quantity: 1, unitAmount: '12500000.50' },
        ],
        createdByUserId: USER_A,
      },
    );
    expect(result.transaction.rateSnapshot).toBe('7450000');
    expect(result.transaction.totalAmount).toBe('12500000.50');
  });

  it('مبلغ نامعتبر خطا می‌دهد', async () => {
    await expect(
      createPosTransactionUseCase(
        { posTransactionRepository, tradeRepository, clock, idGenerator },
        {
          organizationId: ORG,
          type: PosTransactionType.Sale,
          totalAmount: '12.5.5',
          rateSnapshot: '7450000',
          items: [],
          createdByUserId: USER_A,
        },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_MONEY' });
  });

  it('تبدیل بدون سند مرجع تأییدشده خطا می‌دهد', async () => {
    await expect(
      createPosTransactionUseCase(
        { posTransactionRepository, tradeRepository, clock, idGenerator },
        {
          organizationId: ORG,
          type: PosTransactionType.Conversion,
          totalAmount: '1000000',
          rateSnapshot: '7450000',
          referenceDocumentId: null,
          items: [],
          createdByUserId: USER_A,
        },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_REFERENCE_DOCUMENT' });
  });

  it('تبدیل به سند تأییدنشده خطا می‌دهد؛ به سند تأییدشده مجاز است', async () => {
    // معامله تأییدنشده.
    const template = await createTradeTemplateUseCase(
      { templateRepository, clock, idGenerator },
      { organizationId: ORG, code: 'T3', title: 'قالب' },
    );
    const trade = await createTradeUseCase(
      { tradeRepository, templateRepository, clock, idGenerator },
      {
        organizationId: ORG,
        templateId: template.template.id,
        title: 'معامله',
        declaredWeightG: '10',
        declaredFineness: 750,
        createdByUserId: USER_A,
      },
    );

    const deps = { posTransactionRepository, tradeRepository, clock, idGenerator };
    await expect(
      createPosTransactionUseCase(deps, {
        organizationId: ORG,
        type: PosTransactionType.Conversion,
        totalAmount: '1000000',
        rateSnapshot: '7450000',
        referenceDocumentId: trade.trade.id,
        items: [],
        createdByUserId: USER_A,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REFERENCE_DOCUMENT' });

    // تأیید معامله از مسیر تحویل.
    const delivery = await createDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      {
        organizationId: ORG,
        tradeId: trade.trade.id,
        weightG: '10',
        fineness: 750,
        deliveredByUserId: USER_B,
      },
    );
    await confirmDeliveryUseCase(
      { deliveryRepository, tradeRepository, clock, idGenerator },
      { deliveryId: delivery.delivery.id, confirmedByUserId: USER_A },
    );
    await confirmTradeUseCase(
      { tradeRepository },
      { tradeId: trade.trade.id, confirmedByUserId: USER_B },
    );

    const ok = await createPosTransactionUseCase(deps, {
      organizationId: ORG,
      type: PosTransactionType.Conversion,
      totalAmount: '1000000',
      rateSnapshot: '7450000',
      referenceDocumentId: trade.trade.id,
      items: [],
      createdByUserId: USER_A,
    });
    expect(ok.transaction.referenceDocumentId).toBe(trade.trade.id);
  });
});

describe('keifi — سفارش تعمیر/سفارشی', () => {
  let repairOrderRepository: InMemoryRepairOrderRepository;
  let clock: Clock;
  let idGenerator: IdGenerator;

  beforeEach(() => {
    repairOrderRepository = new InMemoryRepairOrderRepository();
    clock = fixedClock();
    idGenerator = sequentialIdGenerator();
  });

  it('ثبت سفارش تعمیر در وضعیت received', async () => {
    const result = await createRepairOrderUseCase(
      { repairOrderRepository, clock, idGenerator },
      {
        organizationId: ORG,
        kind: 'repair',
        title: 'تعمیر انگشتر',
        description: 'تغییر سایز',
        weightG: '5.2000',
        fineness: 750,
        estimatedCost: '500000',
        customerId: 'customer-1',
      },
    );
    expect(result.order.status).toBe(RepairOrderStatus.Received);
    expect(result.order.kind).toBe('repair');
  });

  it('انتقال وضعیت مجاز received → in_progress → ready', async () => {
    const created = await createRepairOrderUseCase(
      { repairOrderRepository, clock, idGenerator },
      {
        organizationId: ORG,
        kind: 'custom',
        title: 'سفارش اختصاصی',
        description: '',
        weightG: '12.0000',
        fineness: 916,
        estimatedCost: '2500000',
        customerId: 'customer-2',
      },
    );
    const inProgress = await transitionRepairOrderUseCase(
      { repairOrderRepository, clock, idGenerator },
      { orderId: created.order.id, to: RepairOrderStatus.InProgress },
    );
    expect(inProgress.order.status).toBe(RepairOrderStatus.InProgress);
    const ready = await transitionRepairOrderUseCase(
      { repairOrderRepository, clock, idGenerator },
      { orderId: created.order.id, to: RepairOrderStatus.Ready },
    );
    expect(ready.order.status).toBe(RepairOrderStatus.Ready);
  });

  it('انتقال غیرمجاز received → delivered خطا می‌دهد', async () => {
    const created = await createRepairOrderUseCase(
      { repairOrderRepository, clock, idGenerator },
      {
        organizationId: ORG,
        kind: 'repair',
        title: 'تعمیر',
        description: '',
        weightG: '3.0000',
        fineness: 750,
        estimatedCost: '100000',
        customerId: 'customer-3',
      },
    );
    await expect(
      transitionRepairOrderUseCase(
        { repairOrderRepository, clock, idGenerator },
        { orderId: created.order.id, to: RepairOrderStatus.Delivered },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_REPAIR_TRANSITION' });
  });
});

describe('keifi — اعتبارسنجی سمت سرور مبلغ POS', () => {
  const ORG = '11111111-1111-4111-8111-111111111111';
  const USER = '33333333-3333-4333-8333-333333333333';
  let deps: {
    posTransactionRepository: InMemoryPosTransactionRepository;
    tradeRepository: InMemoryTradeRepository;
    clock: Clock;
    idGenerator: IdGenerator;
  };

  beforeEach(() => {
    deps = {
      posTransactionRepository: new InMemoryPosTransactionRepository(),
      tradeRepository: new InMemoryTradeRepository(),
      clock: fixedClock(),
      idGenerator: sequentialIdGenerator(),
    };
  });

  it('مبلغ کل برابر جمع «مبلغ واحد × تعداد» برای چند قلم را می‌پذیرد', async () => {
    const result = await createPosTransactionUseCase(deps, {
      organizationId: ORG,
      type: PosTransactionType.Sale,
      totalAmount: '2500.50',
      rateSnapshot: '7450000',
      items: [
        { skuId: 'sku-1', weightG: '5.2500', fineness: 750, quantity: 2, unitAmount: '1000.25' },
        { skuId: 'sku-2', weightG: '2.0000', fineness: 995, quantity: 1, unitAmount: '500.00' },
      ],
      createdByUserId: USER,
    });
    expect(result.transaction.totalAmount).toBe('2500.50');
  });

  it('مبلغ کل دستکاری‌شده را با POS_TOTAL_MISMATCH رد می‌کند', async () => {
    await expect(
      createPosTransactionUseCase(deps, {
        organizationId: ORG,
        type: PosTransactionType.Sale,
        totalAmount: '9999.00',
        rateSnapshot: '7450000',
        items: [
          { skuId: 'sku-1', weightG: '10.5000', fineness: 750, quantity: 1, unitAmount: '12500000.50' },
        ],
        createdByUserId: USER,
      }),
    ).rejects.toMatchObject({ code: 'POS_TOTAL_MISMATCH' });
  });

  it('فروش بدون قلم را رد می‌کند', async () => {
    await expect(
      createPosTransactionUseCase(deps, {
        organizationId: ORG,
        type: PosTransactionType.Sale,
        totalAmount: '1000.00',
        rateSnapshot: '7450000',
        items: [],
        createdByUserId: USER,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MONEY' });
  });
});
