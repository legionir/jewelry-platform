/** Compliance route test fixtures (extracted to keep test file under 600 lines). */

import type { ReportTransactionRepository, ReportInventoryRepository } from './application/reports.js';

export const ORGANIZATION = 'org-compliance-test';
export const ACTOR = 'user-compliance-test';
export const HEADERS = {
  'x-organization-id': ORGANIZATION,
  'x-user-id': ACTOR,
};

/** Sample transactions for sales report. */
export const transactions: ReportTransactionRepository = {
  async listByOrganization(organizationId) {
    if (organizationId !== ORGANIZATION) return [];
    return [
      {
        id: 'pos-1',
        organizationId: ORGANIZATION,
        type: 'sale',
        totalAmount: '1000.00',
        rateSnapshot: '3500000',
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
      },
      {
        id: 'pos-2',
        organizationId: ORGANIZATION,
        type: 'sale',
        totalAmount: '250.50',
        rateSnapshot: '3500000',
        createdAt: new Date('2026-01-15T00:00:00.000Z'),
      },
      {
        id: 'pos-3',
        organizationId: ORGANIZATION,
        type: 'return',
        totalAmount: '100.00',
        rateSnapshot: '3500000',
        createdAt: new Date('2026-01-20T00:00:00.000Z'),
      },
      {
        id: 'pos-4',
        organizationId: ORGANIZATION,
        type: 'sale',
        totalAmount: '500.00',
        rateSnapshot: '3500000',
        createdAt: new Date('2026-02-10T00:00:00.000Z'),
      },
    ];
  },
};

/** Sample inventory for inventory report. */
export const inventory: ReportInventoryRepository = {
  async listByOrganization(organizationId) {
    if (organizationId !== ORGANIZATION) return [];
    return [
      { skuId: 'sku-1', weightG: '10.5000', rateSnapshot: '3500000', value: '36750000.00' },
      { skuId: 'sku-2', weightG: '2.2500', rateSnapshot: '3500000', value: '7875000.00' },
    ];
  },
};
