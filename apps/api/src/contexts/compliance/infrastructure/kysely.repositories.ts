/**
 * Compliance — پیاده‌سازی Kysely روی جداول rulebook_versions، compliance_invoices
 * و compliance_invoice_items (migration 022).
 *
 * اقلام صورتحساب با هر update حذف و دوباره درج می‌شوند (الگوی receipt در
 * procurement) تا نیازی به تطبیق ردیف‌به‌ردیف نباشد.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import { RulebookVersionStatus } from '../domain/rulebook.js';
import type { RulebookVersion } from '../domain/rulebook.js';
import { InvoiceStatus } from '../domain/invoice.js';
import type { Invoice, InvoiceItem } from '../domain/invoice.js';
import type { InvoiceRepository, RulebookRepository } from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;

const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));
const optDate = (v: unknown): Date | null =>
  v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v));

function toRulebook(r: Row): RulebookVersion {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code),
    version: Number(r.version), content: str(r.content), status: str(r.status) as RulebookVersionStatus,
    effectiveFrom: optDate(r.effective_from), createdByUserId: str(r.created_by_user_id),
    createdAt: date(r.created_at),
  };
}

function toInvoice(r: Row, items: readonly InvoiceItem[]): Invoice {
  return {
    id: str(r.id), organizationId: str(r.organization_id), invoiceNumber: optStr(r.invoice_number),
    status: str(r.status) as InvoiceStatus, items, totalAmount: str(r.total_amount),
    createdByUserId: str(r.created_by_user_id), createdAt: date(r.created_at),
    issuedAt: optDate(r.issued_at),
  };
}

function itemRow(invoiceId: string, item: InvoiceItem): Record<string, unknown> {
  return {
    id: crypto.randomUUID(), invoice_id: invoiceId, sku_id: item.skuId, weight_g: item.weightG,
    fineness: item.fineness, rate_snapshot: item.rateSnapshot, wage_amount: item.wageAmount,
    tax_amount: item.taxAmount, line_total: item.lineTotal,
  };
}

function toItem(r: Row): InvoiceItem {
  return {
    skuId: str(r.sku_id), weightG: str(r.weight_g), fineness: Number(r.fineness),
    rateSnapshot: String(r.rate_snapshot), wageAmount: String(r.wage_amount),
    taxAmount: String(r.tax_amount), lineTotal: String(r.line_total),
  };
}

export class KyselyRulebookRepository implements RulebookRepository {
  constructor(private readonly d: Db) {}

  async create(version: RulebookVersion): Promise<RulebookVersion> {
    await withEffectiveTenant(this.d, version.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('rulebook_versions').values({
        id: version.id, organization_id: version.organizationId, code: version.code,
        version: version.version, content: version.content, status: version.status,
        effective_from: version.effectiveFrom, created_by_user_id: version.createdByUserId,
        created_at: version.createdAt,
      } as never).execute();
    });
    return version;
  }

  async update(version: RulebookVersion): Promise<RulebookVersion> {
    await withEffectiveTenant(this.d, version.organizationId, async (trx) => {
      await (trx as unknown as Db).updateTable('rulebook_versions').set({
        code: version.code, version: version.version, content: version.content,
        status: version.status, effective_from: version.effectiveFrom,
      } as never).where('id', '=', version.id).execute();
    });
    return version;
  }

  async findById(id: string, organizationId?: string): Promise<RulebookVersion | null> {
    if (organizationId === undefined) return null;
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('rulebook_versions').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst());
    return row === undefined ? null : toRulebook(row as Row);
  }

  async listByOrganization(organizationId: string): Promise<RulebookVersion[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('rulebook_versions').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').execute());
    return rows.map((r) => toRulebook(r as Row));
  }
}

export class KyselyComplianceInvoiceRepository implements InvoiceRepository {
  constructor(private readonly d: Db) {}

  async create(invoice: Invoice): Promise<Invoice> {
    await withEffectiveTenant(this.d, invoice.organizationId, async (trx) => {
      const db = trx as unknown as Db;
      await db.insertInto('compliance_invoices').values({
        id: invoice.id, organization_id: invoice.organizationId, invoice_number: invoice.invoiceNumber,
        status: invoice.status, total_amount: invoice.totalAmount,
        created_by_user_id: invoice.createdByUserId, created_at: invoice.createdAt,
        issued_at: invoice.issuedAt,
      } as never).execute();
      for (const item of invoice.items) {
        await db.insertInto('compliance_invoice_items').values(itemRow(invoice.id, item) as never).execute();
      }
    });
    return invoice;
  }

  async update(invoice: Invoice): Promise<Invoice> {
    await withEffectiveTenant(this.d, invoice.organizationId, async (trx) => {
      const db = trx as unknown as Db;
      await db.updateTable('compliance_invoices').set({
        invoice_number: invoice.invoiceNumber, status: invoice.status, total_amount: invoice.totalAmount,
        issued_at: invoice.issuedAt,
      } as never).where('id', '=', invoice.id).execute();
      await db.deleteFrom('compliance_invoice_items').where('invoice_id', '=', invoice.id).execute();
      for (const item of invoice.items) {
        await db.insertInto('compliance_invoice_items').values(itemRow(invoice.id, item) as never).execute();
      }
    });
    return invoice;
  }

  async findById(id: string, organizationId?: string): Promise<Invoice | null> {
    if (organizationId === undefined) return null;
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const row = await db.selectFrom('compliance_invoices').selectAll()
        .where('id', '=', id).where('organization_id', '=', organizationId).executeTakeFirst();
      if (row === undefined) return null;
      return toInvoice(row as Row, await this.items(db, id));
    });
  }

  async findByNumber(organizationId: string, invoiceNumber: string): Promise<Invoice | null> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const row = await db.selectFrom('compliance_invoices').selectAll()
        .where('organization_id', '=', organizationId)
        .where('invoice_number', '=', invoiceNumber).executeTakeFirst();
      if (row === undefined) return null;
      return toInvoice(row as Row, await this.items(db, str(row.id)));
    });
  }

  async listByOrganization(organizationId: string): Promise<Invoice[]> {
    return withEffectiveTenant(this.d, organizationId, async (trx) => {
      const db = trx as unknown as Db;
      const rows = await db.selectFrom('compliance_invoices').selectAll()
        .where('organization_id', '=', organizationId).orderBy('created_at', 'asc').execute();
      const out: Invoice[] = [];
      for (const row of rows) {
        out.push(toInvoice(row as Row, await this.items(db, str((row as Row).id))));
      }
      return out;
    });
  }

  private async items(db: Db, invoiceId: string): Promise<InvoiceItem[]> {
    const rows = await db.selectFrom('compliance_invoice_items').selectAll()
      .where('invoice_id', '=', invoiceId).orderBy('id', 'asc').execute();
    return rows.map((r) => toItem(r as Row));
  }
}
