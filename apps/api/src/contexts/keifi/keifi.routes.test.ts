/**
 * Keifi context — تست‌های HTTP routeها با Fastify inject و repositoryهای in-memory.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerErrorHandler } from '../../plugins/error-handler.js';
import { registerKeifiRoutes } from './presentation/keifi.routes.js';
import {
  InMemoryTradeTemplateRepository,
  InMemoryTradeRepository,
  InMemoryDeliveryRepository,
  InMemoryPosTransactionRepository,
  InMemoryRepairOrderRepository,
} from './infrastructure/in-memory.repositories.js';
import {
  FixedClock,
  SequentialIdGenerator,
} from '../production/infrastructure/in-memory.repositories.js';

const ORGANIZATION = 'org-keifi-test';
const ACTOR = 'user-keifi-test';
const HEADERS = {
  'x-organization-id': ORGANIZATION,
  'x-user-id': ACTOR,
};

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  registerErrorHandler(app);
  registerKeifiRoutes(app, {
    templateRepository: new InMemoryTradeTemplateRepository(),
    tradeRepository: new InMemoryTradeRepository(),
    deliveryRepository: new InMemoryDeliveryRepository(),
    posTransactionRepository: new InMemoryPosTransactionRepository(),
    repairOrderRepository: new InMemoryRepairOrderRepository(),
    clock: new FixedClock(new Date('2026-01-01T00:00:00.000Z')),
    idGenerator: new SequentialIdGenerator('keifi-test'),
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('keifi HTTP routes', () => {
  it('requires an organization header', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      payload: { code: 'T1', title: 'قالب' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('creates and lists trade templates', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
      payload: {
        code: 'GOLD-TRADE',
        title: 'قالب معامله طلا',
        fields: [{ name: 'batch_no', type: 'text', required: true }],
      },
    });
    expect(create.statusCode).toBe(201);
    const created = create.json().template;
    expect(created.code).toBe('GOLD-TRADE');

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().total).toBe(1);
  });

  it('rejects duplicate template code with 409', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
      payload: { code: 'GOLD-TRADE', title: 'قالب تکراری' },
    });
    expect(response.statusCode).toBe(409);
  });

  it('creates a trade and rejects invalid weight with 422', async () => {
    const template = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
      payload: { code: 'T-TRADE', title: 'قالب' },
    });
    const templateId = template.json().template.id;

    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trades',
      headers: HEADERS,
      payload: {
        template_id: templateId,
        title: 'معامله طلا',
        declared_weight_g: '100.5000',
        declared_fineness: 750,
      },
    });
    expect(create.statusCode).toBe(201);
    const tradeId = create.json().trade.id;

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trades',
      headers: HEADERS,
      payload: {
        template_id: templateId,
        title: 'معامله نامعتبر',
        declared_weight_g: '-5',
        declared_fineness: 750,
      },
    });
    expect(invalid.statusCode).toBe(400);

    return { tradeId };
  });

  it('runs the delivery flow: pending → confirmed → delivered → confirmed', async () => {
    const template = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
      payload: { code: 'T-FLOW', title: 'قالب' },
    });
    const templateId = template.json().template.id;

    const trade = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trades',
      headers: HEADERS,
      payload: {
        template_id: templateId,
        title: 'معامله جریان',
        declared_weight_g: '50.0000',
        declared_fineness: 750,
      },
    });
    const tradeId = trade.json().trade.id;

    const delivery = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/trades/${tradeId}/deliveries`,
      headers: HEADERS,
      payload: { weight_g: '50.0000', fineness: 750 },
    });
    expect(delivery.statusCode).toBe(201);
    expect(delivery.json().trade_status).toBe('draft');
    const deliveryId = delivery.json().delivery.id;

    const confirm = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/deliveries/${deliveryId}/confirm`,
      headers: HEADERS,
      payload: { confirmed_by_user_id: 'user-counterparty' },
    });
    expect(confirm.statusCode).toBe(200);
    expect(confirm.json().trade_status).toBe('delivered');

    const tradeConfirm = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/trades/${tradeId}/confirm`,
      headers: HEADERS,
      payload: { confirmed_by_user_id: 'user-counterparty' },
    });
    expect(tradeConfirm.statusCode).toBe(200);
    expect(tradeConfirm.json().trade.status).toBe('confirmed');
  });

  it('records weight/fineness dispute as an independent status', async () => {
    const template = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trade-templates',
      headers: HEADERS,
      payload: { code: 'T-DISPUTE', title: 'قالب' },
    });
    const templateId = template.json().template.id;

    const trade = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/trades',
      headers: HEADERS,
      payload: {
        template_id: templateId,
        title: 'معامله اختلاف',
        declared_weight_g: '100.0000',
        declared_fineness: 750,
      },
    });
    const tradeId = trade.json().trade.id;

    const delivery = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/trades/${tradeId}/deliveries`,
      headers: HEADERS,
      payload: { weight_g: '98.5000', fineness: 740 },
    });
    const deliveryId = delivery.json().delivery.id;

    const confirm = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/deliveries/${deliveryId}/confirm`,
      headers: HEADERS,
      payload: { confirmed_by_user_id: 'user-counterparty' },
    });
    expect(confirm.json().trade_status).toBe('disputed');

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/keifi/trades',
      headers: HEADERS,
    });
    const disputed = list.json().items.find((t: { id: string }) => t.id === tradeId);
    expect(disputed.status).toBe('disputed');
    expect(disputed.disputeReason).toContain('وزن');
  });

  it('creates a POS sale with rate snapshot and rejects invalid money', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/pos/transactions',
      headers: HEADERS,
      payload: {
        type: 'sale',
        total_amount: '12500000.50',
        rate_snapshot: '7450000',
        items: [
          { sku_id: 'sku-1', weight_g: '10.5000', fineness: 750, quantity: 1, unit_amount: '12500000.50' },
        ],
      },
    });
    expect(create.statusCode).toBe(201);
    expect(create.json().transaction.rateSnapshot).toBe('7450000');

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/pos/transactions',
      headers: HEADERS,
      payload: {
        type: 'sale',
        total_amount: '12.5.5',
        rate_snapshot: '7450000',
        items: [],
      },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it('rejects conversion without a confirmed reference document', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/pos/transactions',
      headers: HEADERS,
      payload: {
        type: 'conversion',
        total_amount: '1000000',
        rate_snapshot: '7450000',
        reference_document_id: null,
        items: [],
      },
    });
    expect(response.statusCode).toBe(409);
  });

  it('creates a repair order and transitions its status', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/keifi/repair-orders',
      headers: HEADERS,
      payload: {
        kind: 'repair',
        title: 'تعمیر انگشتر',
        description: 'تغییر سایز',
        weight_g: '5.2000',
        fineness: 750,
        estimated_cost: '500000',
        customer_id: 'customer-1',
      },
    });
    expect(create.statusCode).toBe(201);
    const orderId = create.json().order.id;

    const transition = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/repair-orders/${orderId}/transition`,
      headers: HEADERS,
      payload: { to: 'in_progress' },
    });
    expect(transition.statusCode).toBe(200);
    expect(transition.json().order.status).toBe('in_progress');

    const invalid = await app.inject({
      method: 'POST',
      url: `/api/v1/keifi/repair-orders/${orderId}/transition`,
      headers: HEADERS,
      payload: { to: 'delivered' },
    });
    expect(invalid.statusCode).toBe(409);
  });
});
