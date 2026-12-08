/*
 * Procurement context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود. همه repositoryها
 * tenant-scoped هستند: جست‌وجو بر اساس organizationId و در صورت عدم تطابق، null
 * یا فهرست خالی برمی‌گرداند.
 */

import type { Rfq } from '../domain/rfq.js';
import type { Quotation } from '../domain/quotation.js';
import type { PurchaseOrder } from '../domain/purchase-order.js';
import type { SalesOrder } from '../domain/sales-order.js';
import type { ChangeRequest } from '../domain/change-request.js';
import type {
  ChangeRequestRepository,
  ListChangeRequestsOptions,
  ListPurchaseOrdersOptions,
  ListQuotationsOptions,
  ListRfqsOptions,
  ListSalesOrdersOptions,
  PurchaseOrderRepository,
  QuotationRepository,
  RfqRepository,
  SalesOrderRepository,
} from '../application/ports.js';

/** repository in-memory RFQها. */
export class InMemoryRfqRepository implements RfqRepository {
  private readonly rfqs = new Map<string, Rfq>();

  async create(rfq: Rfq): Promise<Rfq> {
    this.rfqs.set(rfq.id, rfq);
    return rfq;
  }

  async save(rfq: Rfq): Promise<Rfq> {
    this.rfqs.set(rfq.id, rfq);
    return rfq;
  }

  async findById(organizationId: string, id: string): Promise<Rfq | null> {
    const rfq = this.rfqs.get(id);
    if (rfq === undefined || rfq.organizationId !== organizationId) {
      return null;
    }
    return rfq;
  }

  async findByIdAsParty(partyOrganizationId: string, id: string): Promise<Rfq | null> {
    const rfq = this.rfqs.get(id);
    if (
      rfq === undefined ||
      (rfq.organizationId !== partyOrganizationId && rfq.sourceOrganizationId !== partyOrganizationId)
    ) {
      return null;
    }
    return rfq;
  }

  async findByCode(organizationId: string, code: string): Promise<Rfq | null> {
    for (const rfq of this.rfqs.values()) {
      if (rfq.organizationId === organizationId && rfq.code === code) {
        return rfq;
      }
    }
    return null;
  }

  async listByOrganization(organizationId: string, options: ListRfqsOptions): Promise<{ items: Rfq[]; total: number }> {
    let items = [...this.rfqs.values()].filter((rfq) => rfq.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((rfq) => rfq.status === options.status);
    }
    if (options.sourceOrganizationId !== undefined) {
      items = items.filter((rfq) => rfq.sourceOrganizationId === options.sourceOrganizationId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory نقل‌قول‌ها. */
export class InMemoryQuotationRepository implements QuotationRepository {
  private readonly quotations = new Map<string, Quotation>();

  async create(quotation: Quotation): Promise<Quotation> {
    this.quotations.set(quotation.id, quotation);
    return quotation;
  }

  async save(quotation: Quotation): Promise<Quotation> {
    this.quotations.set(quotation.id, quotation);
    return quotation;
  }

  async findById(organizationId: string, id: string): Promise<Quotation | null> {
    const quotation = this.quotations.get(id);
    if (quotation === undefined || quotation.organizationId !== organizationId) {
      return null;
    }
    return quotation;
  }

  async findByIdAsParty(partyOrganizationId: string, id: string): Promise<Quotation | null> {
    const quotation = this.quotations.get(id);
    if (
      quotation === undefined ||
      (quotation.organizationId !== partyOrganizationId && quotation.buyerOrganizationId !== partyOrganizationId)
    ) {
      return null;
    }
    return quotation;
  }

  async findByCode(organizationId: string, code: string): Promise<Quotation | null> {
    for (const quotation of this.quotations.values()) {
      if (quotation.organizationId === organizationId && quotation.code === code) {
        return quotation;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options: ListQuotationsOptions,
  ): Promise<{ items: Quotation[]; total: number }> {
    let items = [...this.quotations.values()].filter((q) => q.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((q) => q.status === options.status);
    }
    if (options.rfqId !== undefined) {
      items = items.filter((q) => q.rfqId === options.rfqId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory سفارش‌های خرید. */
export class InMemoryPurchaseOrderRepository implements PurchaseOrderRepository {
  private readonly orders = new Map<string, PurchaseOrder>();

  async create(order: PurchaseOrder): Promise<PurchaseOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async save(order: PurchaseOrder): Promise<PurchaseOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async findById(organizationId: string, id: string): Promise<PurchaseOrder | null> {
    const order = this.orders.get(id);
    if (order === undefined || order.organizationId !== organizationId) {
      return null;
    }
    return order;
  }

  async findByCode(organizationId: string, code: string): Promise<PurchaseOrder | null> {
    for (const order of this.orders.values()) {
      if (order.organizationId === organizationId && order.code === code) {
        return order;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options: ListPurchaseOrdersOptions,
  ): Promise<{ items: PurchaseOrder[]; total: number }> {
    let items = [...this.orders.values()].filter((o) => o.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((o) => o.status === options.status);
    }
    if (options.supplierOrganizationId !== undefined) {
      items = items.filter((o) => o.supplierOrganizationId === options.supplierOrganizationId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory درخواست‌های تغییر. */
export class InMemoryChangeRequestRepository implements ChangeRequestRepository {
  private readonly changeRequests = new Map<string, ChangeRequest>();

  async create(changeRequest: ChangeRequest): Promise<ChangeRequest> {
    this.changeRequests.set(changeRequest.id, changeRequest);
    return changeRequest;
  }

  async save(changeRequest: ChangeRequest): Promise<ChangeRequest> {
    this.changeRequests.set(changeRequest.id, changeRequest);
    return changeRequest;
  }

  async findById(organizationId: string, id: string): Promise<ChangeRequest | null> {
    const changeRequest = this.changeRequests.get(id);
    if (changeRequest === undefined || changeRequest.organizationId !== organizationId) {
      return null;
    }
    return changeRequest;
  }

  async listByOrganization(
    organizationId: string,
    options: ListChangeRequestsOptions,
  ): Promise<{ items: ChangeRequest[]; total: number }> {
    let items = [...this.changeRequests.values()].filter((c) => c.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((c) => c.status === options.status);
    }
    if (options.purchaseOrderId !== undefined) {
      items = items.filter((c) => c.purchaseOrderId === options.purchaseOrderId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}

/** repository in-memory سفارش‌های فروش (دفتر فروشنده). */
export class InMemorySalesOrderRepository implements SalesOrderRepository {
  private readonly orders = new Map<string, SalesOrder>();

  async create(order: SalesOrder): Promise<SalesOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async save(order: SalesOrder): Promise<SalesOrder> {
    this.orders.set(order.id, order);
    return order;
  }

  async findById(organizationId: string, id: string): Promise<SalesOrder | null> {
    const order = this.orders.get(id);
    if (order === undefined || order.organizationId !== organizationId) {
      return null;
    }
    return order;
  }

  async findBySourcePurchaseOrderId(
    organizationId: string,
    sourcePurchaseOrderId: string,
  ): Promise<SalesOrder | null> {
    for (const order of this.orders.values()) {
      if (
        order.organizationId === organizationId &&
        order.sourcePurchaseOrderId === sourcePurchaseOrderId
      ) {
        return order;
      }
    }
    return null;
  }

  async listByOrganization(
    organizationId: string,
    options: ListSalesOrdersOptions,
  ): Promise<{ items: SalesOrder[]; total: number }> {
    let items = [...this.orders.values()].filter((o) => o.organizationId === organizationId);
    if (options.status !== undefined) {
      items = items.filter((o) => o.status === options.status);
    }
    if (options.buyerOrganizationId !== undefined) {
      items = items.filter((o) => o.buyerOrganizationId === options.buyerOrganizationId);
    }
    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const total = items.length;
    const offset = options.offset ?? 0;
    const limit = options.limit ?? items.length;
    return { items: items.slice(offset, offset + limit), total };
  }
}
